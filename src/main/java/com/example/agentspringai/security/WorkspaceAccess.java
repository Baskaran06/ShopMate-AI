package com.example.agentspringai.security;

import com.nimbusds.jose.jwk.source.ImmutableSecret;
import jakarta.servlet.DispatcherType;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.http.HttpStatus;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.*;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import java.security.NoSuchAlgorithmException;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Map;

/** Optional single-owner authentication. Signing keys expire with this process. */
@RestController
@RequestMapping("/api/session")
public class WorkspaceAccess {
    private final String hash;
    private final BCryptPasswordEncoder encoder = new BCryptPasswordEncoder();
    private final SecretKey signingKey;

    public WorkspaceAccess(@Value("${shopmate.password-hash:}") String hash) throws NoSuchAlgorithmException {
        this.hash = hash;
        if (!hash.isBlank() && !hash.matches("\\$2[aby]\\$\\d\\d\\$[./A-Za-z0-9]{53}"))
            throw new IllegalArgumentException("SHOPMATE_PASSWORD_HASH must contain a BCrypt hash");
        KeyGenerator generator = KeyGenerator.getInstance("HmacSHA256");
        generator.init(256);
        signingKey = generator.generateKey();
    }

    @Bean
    SecurityFilterChain security(HttpSecurity http) throws Exception {
        var decoder = NimbusJwtDecoder.withSecretKey(signingKey).macAlgorithm(MacAlgorithm.HS256).build();
        decoder.setJwtValidator(JwtValidators.createDefaultWithIssuer("shopmate"));
        // Only a manually attached Bearer token authenticates a request. No cookies.
        http.csrf(csrf -> csrf.disable()).sessionManagement(m -> m.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .authorizeHttpRequests(auth -> {
                    auth.dispatcherTypeMatchers(DispatcherType.ASYNC, DispatcherType.ERROR).permitAll()
                            .requestMatchers("/", "/index.html", "/assets/**", "/images/**", "/api/session",
                                    "/actuator/health").permitAll();
                    if (hash.isBlank()) auth.anyRequest().permitAll();
                    else auth.anyRequest().authenticated();
                })
                .oauth2ResourceServer(oauth -> oauth.jwt(jwt -> jwt.decoder(decoder)));
        return http.build();
    }

    @GetMapping
    public Map<String,Boolean> status() {
        return Map.of("required", !hash.isBlank());
    }

    public record Login(String password) {}

    @PostMapping
    public Map<String,String> login(@RequestBody Login input) {
        if (hash.isBlank() || input.password() == null || input.password().length() > 128 ||
                !encoder.matches(input.password(), hash))
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED);
        var now = Instant.now();
        var claims = JwtClaimsSet.builder().subject("shopper").issuer("shopmate").issuedAt(now)
                .expiresAt(now.plus(8, ChronoUnit.HOURS)).build();
        var jwt = new NimbusJwtEncoder(new ImmutableSecret<>(signingKey));
        var token = jwt.encode(JwtEncoderParameters.from(JwsHeader.with(MacAlgorithm.HS256).build(), claims));
        return Map.of("token", token.getTokenValue());
    }
}
