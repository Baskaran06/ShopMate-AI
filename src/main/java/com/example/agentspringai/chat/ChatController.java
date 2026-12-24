package com.example.agentspringai.chat;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.http.codec.ServerSentEvent;
import org.springframework.web.bind.annotation.*;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;
import reactor.core.publisher.Sinks;

import java.util.Map;

@RestController
@RequestMapping("/api/chat")
public class ChatController {
    private final ShoppingAgent agent;
    private final boolean voice;

    public ChatController(ShoppingAgent agent, @Value("${sarvam.api.key:}") String speechKey) {
        this.agent = agent;
        this.voice = !speechKey.isBlank();
    }

    @GetMapping("/capabilities")
    public Map<String, Boolean> capabilities() {
        return Map.of("ai", agent.enabled(), "voice", voice);
    }

    @PostMapping
    public Mono<ShoppingAgent.Response> chat(@RequestBody ChatRequest request) {
        return agent.answer(request.checked(), ignored -> {});
    }

    @PostMapping(value = "/stream", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public Flux<ServerSentEvent<?>> stream(@RequestBody ChatRequest request) {
        var checked = request.checked();
        return Flux.defer(() -> {
            var steps = Sinks.many().unicast().<String>onBackpressureBuffer();
            var events = steps.asFlux().map(step -> event("activity", step));
            var output = agent.answer(checked, steps::tryEmitNext)
                    .doOnSuccess(result -> steps.tryEmitComplete())
                    .flatMapMany(result -> Flux.just(event("token", result.answer()), event("done", result)));
            return Flux.merge(events, output);
        });
    }

    private ServerSentEvent<?> event(String name, Object value) {
        return ServerSentEvent.builder(value).event(name).build();
    }
}
