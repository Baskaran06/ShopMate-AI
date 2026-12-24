package com.example.agentspringai.chat;

import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.util.List;
import java.util.Set;

public record ChatRequest(String question, String language, List<Turn> history,
                          BigDecimal budget, String category, List<Long> productIds, String preferences) {
    public ChatRequest(String question, String language, List<Turn> history, BigDecimal budget,
                       String category, List<Long> productIds) {
        this(question, language, history, budget, category, productIds, "");
    }
    public record Turn(String role, String text, List<Long> productIds) {}

    ChatRequest checked() {
        List<Turn> previous = history == null ? List.of() : history;
        List<Long> ids = productIds == null ? List.of() : productIds;
        if (question == null || question.isBlank() || question.length() > 2000
                || (category != null && category.length() > 100)
                || (preferences != null && preferences.length() > 300)
                || (budget != null && (budget.signum() < 0 || budget.scale() > 2
                    || budget.compareTo(BigDecimal.valueOf(1_000_000_000)) > 0))
                || ids.size() > 4 || ids.stream().anyMatch(id -> id == null || id <= 0)
                || previous.size() > 10 || previous.stream().anyMatch(t -> t == null
                || (!"user".equals(t.role) && !"assistant".equals(t.role))
                || t.text == null || t.text.length() > 4000
                || (t.productIds != null && t.productIds.size() > 10))) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid shopping request.");
        }
        String locale = language != null && Set.of("Hindi", "Tamil").contains(language) ? language : "English";
        return new ChatRequest(question.strip(), locale, previous, budget, category, ids,
                preferences == null ? "" : preferences.strip());
    }
}
