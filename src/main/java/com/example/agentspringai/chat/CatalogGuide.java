package com.example.agentspringai.chat;

import com.example.agentspringai.catalog.Product;
import com.example.agentspringai.catalog.ProductCatalogVectorIndexer;
import com.example.agentspringai.catalog.ProductCatalogService;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.text.NumberFormat;
import java.util.*;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

@Service
class CatalogGuide {
    private static final Pattern FOLLOW_UP = Pattern.compile(
            "\\b(them|those|these|that|this|it|ones?|which|cheaper|cheapest|first|second|third|compare|more|stock)\\b");
    private static final Map<String, String> ALIASES = Map.ofEntries(
            Map.entry("phone", "smartphone"), Map.entry("mobile", "smartphone"),
            Map.entry("earphones", "headphones"), Map.entry("headset", "headphones"),
            Map.entry("audio", "speaker headphones"), Map.entry("music", "speaker headphones"),
            Map.entry("smartwatch", "watch"), Map.entry("computer", "laptop"),
            Map.entry("work", "desk laptop keyboard mouse monitor"), Map.entry("office", "desk laptop keyboard mouse monitor"),
            Map.entry("gaming", "keyboard mouse monitor"), Map.entry("workout", "fitness yoga shoes"),
            Map.entry("travel", "portable backpack bottle headphones"), Map.entry("trip", "portable backpack bottle"),
            Map.entry("gift", "watch headphones speaker mug bottle"), Map.entry("gifts", "watch headphones speaker mug bottle"));

    private final ProductCatalogService catalog;

    private final ProductCatalogVectorIndexer vectors;

    CatalogGuide(ProductCatalogService catalog, ProductCatalogVectorIndexer vectors) {
        this.vectors = vectors;
        this.catalog = catalog;
    }

    record Selection(List<Product> candidates, List<Product> matches, Budget budget, boolean hybrid, boolean bundle) {}

    Selection select(ChatRequest request) {
        List<Product> all = catalog.search(null);
        String q = request.question().toLowerCase(Locale.ROOT);
        Budget budget = BundlePlanner.budget(request);
        boolean bundle = BundlePlanner.requested(request);
        List<Product> allowed = all.stream()
                .filter(p -> request.productIds().isEmpty() || request.productIds().contains(p.getId()))
                .filter(p -> request.category() == null || request.category().isBlank()
                        || request.category().equalsIgnoreCase(p.getCategory()))
                .filter(p -> bundle || budget.fits(p.getPrice()))
                .filter(p -> bundle || p.getQuantity() > 0 || !request.productIds().isEmpty() || q.contains("stock"))
                .sorted(Comparator.comparing(Product::getPrice)).toList();

        if (bundle) return new Selection(allowed, List.of(), budget, false, true);
        // Named products take priority over secondary matches in other descriptions.
        Set<String> terms = new HashSet<>(Arrays.asList(q.split("[^\\p{L}\\p{N}]+")));
        boolean gift = terms.contains("gifts") || terms.contains("gift");
        List<Product> explicit = all.stream().filter(p -> overlaps(p.getName(), terms)).toList();
        terms.stream().map(ALIASES::get).filter(Objects::nonNull).toList()
                .forEach(words -> terms.addAll(Arrays.asList(words.split(" "))));
        List<Product> named = all.stream().filter(p -> overlaps(p.getName(), terms)).toList();
        List<Product> relevant = all.stream().filter(p -> overlaps(p.getCategory(), terms)
                || overlaps(p.getDescription(), terms)).toList();
        List<Product> targets = !named.isEmpty() ? named : relevant;
        if (targets.isEmpty() && FOLLOW_UP.matcher(q).find() && request.productIds().isEmpty()) {
            List<Long> ids = request.history().reversed().stream()
                    .filter(t -> "assistant".equals(t.role()) && t.productIds() != null && !t.productIds().isEmpty())
                    .map(ChatRequest.Turn::productIds).findFirst().orElse(List.of());
            if (!ids.isEmpty()) {
                int index = terms.contains("first") ? 0 : terms.contains("second") ? 1 : terms.contains("third") ? 2 : -1;
                targets = all.stream().filter(p -> index < 0 ? ids.contains(p.getId())
                        : index < ids.size() && ids.get(index).equals(p.getId())).toList();
            }
        }
        if (!request.productIds().isEmpty()) targets = allowed;
        boolean general = budget.amount() != null || request.category() != null || request.budget() != null || gift ||
                q.matches(".*\\b(all|products|catalog|options|cheap|cheapest|affordable|picks|recommend|surprise|best|budget)\\b.*");
        List<Product> filtered = targets.isEmpty() ? (general ? allowed : List.of())
                : allowed.stream().filter(targets::contains).toList();
        if (filtered.isEmpty() && gift) filtered = allowed;
        int limit = q.contains("cheapest") || q.contains("cheaper") || q.contains("surprise") ? 1 : 4;
        // A specific lookup should not become a comparison with unrelated cheap items.
        if (request.productIds().isEmpty() && !explicit.isEmpty() && !gift
                && !q.matches(".*\\b(compare|vs|versus|alternatives?|similar|instead|other|or|and|like|than)\\b.*")) {
            allowed = allowed.stream().filter(explicit::contains).toList();
            filtered = allowed;
        }
        if (!targets.isEmpty() && FOLLOW_UP.matcher(q).find() && explicit.isEmpty()
                && named.isEmpty() && relevant.isEmpty()) allowed = filtered;

        // Combine text and semantic ranks, then join only against current, eligible rows.
        List<Long> semantic = request.productIds().isEmpty() ? vectors.retrieve(q) : List.of();
        if (!semantic.isEmpty()) {
            List<Product> lexical = filtered;
            List<Product> fused = allowed.stream()
                    .filter(p -> lexical.contains(p) || semantic.contains(p.getId()))
                    .sorted(Comparator.comparingDouble((Product p) -> rank(lexical.indexOf(p))
                            + rank(semantic.indexOf(p.getId()))).reversed()).toList();
            if (!fused.isEmpty()) {
                allowed = fused;
                filtered = fused;
            }
        }
        if (!request.preferences().isBlank() && !q.contains("cheap")) {
            Set<String> interests = new HashSet<>(Arrays.asList(request.preferences().toLowerCase(Locale.ROOT).split("\\W+")));
            interests.stream().map(ALIASES::get).filter(Objects::nonNull).toList()
                    .forEach(words -> interests.addAll(Arrays.asList(words.split(" "))));
            filtered = filtered.stream().sorted(Comparator.comparing((Product p) ->
                    !overlaps(p.getName(), interests) && !overlaps(p.getDescription(), interests))).toList();
        }
        return new Selection(allowed, filtered.stream().limit(limit).toList(), budget, !semantic.isEmpty(), false);
    }

    private static double rank(int position) {
        return position < 0 ? 0 : 1.0 / (10 + position);
    }

    private static boolean overlaps(String field, Set<String> terms) {
        if (field == null) return false;
        for (String word : field.toLowerCase(Locale.ROOT).split("[^\\p{L}\\p{N}]+")) {
            if (word.length() < 3 || Set.of("for", "and", "with", "the", "two", "has", "daily").contains(word)) continue;
            if (terms.contains(word) || terms.contains(word + "s")
                    || (word.endsWith("s") && terms.contains(word.substring(0, word.length() - 1)))) return true;
        }
        return false;
    }

    static String fallback(List<Product> matches, String language) {
        if (matches.isEmpty()) return switch (language) {
            case "Hindi" -> "कोई मेल नहीं मिला। किसी उत्पाद का नाम लिखें या अपना बजट बदलें।";
            case "Tamil" -> "பொருத்தமான பொருள் இல்லை. பொருளின் பெயரை உள்ளிடவும் அல்லது பட்ஜெட்டை மாற்றவும்.";
            default -> "I couldn’t find a match. Try a product name, a category or a different budget.";
        };
        String lead = switch (language) {
            case "Hindi" -> "कैटलॉग से आपके लिए विकल्प";
            case "Tamil" -> "உங்களுக்கான பொருட்கள்";
            default -> matches.size() == 1 ? "Here’s a match from the catalog" : "Here are the closest matches";
        };
        var price = NumberFormat.getCurrencyInstance(Locale.forLanguageTag("en-IN"));
        price.setMinimumFractionDigits(0);
        return lead + "\n\n" + matches.stream().map(p -> "- **" + p.getName() + "** · " + price.format(p.getPrice())
                + " — " + Objects.toString(p.getDescription(), p.getCategory()) + " (" + p.getQuantity()
                + switch (language) {
                    case "Hindi" -> " उपलब्ध)";
                    case "Tamil" -> " இருப்பில்)";
                    default -> " in stock)";
                }).collect(Collectors.joining("\n"));
    }
}

