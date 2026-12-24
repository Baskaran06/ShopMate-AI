package com.example.agentspringai.speech;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.http.HttpEntity;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.util.MultiValueMap;
import org.springframework.web.client.RestClient;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;
import org.springframework.http.client.MultipartBodyBuilder;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.io.IOException;

@Service
public class SarvamSpeechService {
    private static final Logger logger = LoggerFactory.getLogger(SarvamSpeechService.class);
    private final RestClient restClient;
    private final String apiKey;
    private final String model;
    private final String mode;

    public SarvamSpeechService(
            RestClient.Builder restClientBuilder,
            @Value("${sarvam.api.base-url}") String baseUrl,
            @Value("${sarvam.api.key}") String apiKey,
            @Value("${sarvam.stt.model}") String model,
            @Value("${sarvam.stt.mode}") String mode) {
        this.restClient = restClientBuilder.baseUrl(baseUrl).build();
        this.apiKey = apiKey;
        this.model = model;
        this.mode = mode;
    }

    public SpeechTranscription transcribe(MultipartFile audio) {
        if (apiKey == null || apiKey.isBlank()) {
            throw new IllegalStateException("Voice transcription is not configured. Set SARVAM_API_KEY.");
        }
        if (audio == null || audio.isEmpty()) {
            throw new IllegalArgumentException("Please provide a non-empty audio recording.");
        }
        try {
            String filename = audio.getOriginalFilename() == null ? "voice.webm" : audio.getOriginalFilename();
            String uploadedType = audio.getContentType();
            // MediaRecorder reports codecs as a MIME parameter (for example,
            // audio/webm;codecs=opus), but Sarvam accepts the base MIME type only.
            String baseType = uploadedType == null || uploadedType.isBlank()
                    ? "audio/webm"
                    : uploadedType.split(";", 2)[0].trim();
            MediaType mediaType = MediaType.parseMediaType(baseType);
            if (!"audio".equalsIgnoreCase(mediaType.getType())) {
                throw new IllegalArgumentException("Upload an audio recording.");
            }
            ByteArrayResource resource = new ByteArrayResource(audio.getBytes()) {
                @Override
                public String getFilename() { return filename; }
            };

            MultipartBodyBuilder form = new MultipartBodyBuilder();
            form.part("file", resource).filename(filename).contentType(mediaType);
            form.part("model", model);
            form.part("mode", mode);
            MultiValueMap<String, HttpEntity<?>> body = form.build();

            SpeechTranscription result = restClient.post()
                    .uri("/speech-to-text")
                    .header("api-subscription-key", apiKey)
                    .contentType(MediaType.MULTIPART_FORM_DATA)
                    .body(body)
                    .retrieve()
                    .body(SpeechTranscription.class);
            if (result == null || result.transcript() == null || result.transcript().isBlank()) {
                throw new IllegalStateException("No speech was recognized. Try recording again.");
            }
            return result;
        } catch (IOException e) {
            throw new IllegalArgumentException("Could not read the audio recording.", e);
        } catch (RestClientResponseException e) {
            logger.warn("Speech provider returned HTTP {}", e.getStatusCode().value());
            throw new IllegalStateException("Could not transcribe this recording. Please try again.", e);
        } catch (RestClientException e) {
            Throwable cause = e;
            while (cause.getCause() != null) cause = cause.getCause();
            logger.warn("Speech request failed ({})", cause.getClass().getSimpleName());
            throw new IllegalStateException("Could not reach Sarvam speech-to-text. Check the network and Sarvam service availability.", e);
        }
    }
}
