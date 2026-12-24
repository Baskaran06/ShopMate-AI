package com.example.agentspringai.chat;

import java.math.BigDecimal;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Pattern;

/** A text constraint can narrow, but never widen, a selected spending limit. */
record Budget(BigDecimal amount, boolean exclusive) {
    private static final Pattern AMOUNT = Pattern.compile(
            "(?:(under|below|less than|up to|upto|within|at most|maximum|max|budget(?: of| is)?|<=?)\\s*[:=]?\\s*(?:₹|rs\\.?|inr)?"
            + "|(?:₹|rs\\.?|inr)\\s*|(?:i have|spend|for|make it|to)\\s+(?=\\d[\\d,.]*\\s*(?:k\\b|rupees)))"
            + "\\s*(\\d[\\d,]*(?:\\.\\d{1,2})?)\\s*(k|lakh)?\\b");

    static Budget from(ChatRequest request) {
        Budget result = new Budget(request.budget(), false);
        var m = AMOUNT.matcher(request.question().toLowerCase(Locale.ROOT));
        if (m.find()) {
            boolean strict = m.group(1) != null && Set.of("under","below","less than","<").contains(m.group(1));
            int scale = "k".equals(m.group(3)) ? 3 : "lakh".equals(m.group(3)) ? 5 : 0;
            var value = new BigDecimal(m.group(2).replace(",", "")).movePointRight(scale);
            if (result.amount == null || value.compareTo(result.amount) <= 0) result = new Budget(value, strict);
        }
        return result;
    }

    boolean fits(BigDecimal price) {
        return amount == null || price.compareTo(amount) < (exclusive ? 0 : 1);
    }
}
