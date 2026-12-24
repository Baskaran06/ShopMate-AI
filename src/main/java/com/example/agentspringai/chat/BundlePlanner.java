package com.example.agentspringai.chat;

import com.example.agentspringai.catalog.Product;
import java.math.BigDecimal;
import java.util.*;
import java.util.regex.Pattern;

/** Enumerate all feasible kits for the small catalog. A second device or storage
 * option doesn't add utility unless specifically requested. */
final class BundlePlanner {
    private static final Pattern KIT = Pattern.compile(
            "\\b(set[ -]?up|bundle|kit|workstation|build me|shopping list|shopping plan|everything i need|starter pack)\\b|सेटअप|தொகுப்பு");
    private static final Pattern REFINE = Pattern.compile(
            "\\b(instead|remove|without|exclude|change|reduce|make it|add|cheaper|adjust|swap|keep|raise|lower|replace)\\b");
    record Plan(List<Long> ids, BigDecimal total, BigDecimal budget, BigDecimal remaining,
                List<Long> alternative, BigDecimal alternativeTotal, List<String> missing) {}
    record Result(Plan plan, List<Product> items) {}
    private record Option(Product item, String role, int weight) {}
    private record Choice(List<Product> items, int score, BigDecimal total) {}

    static boolean requested(ChatRequest r) {
        if (!r.productIds().isEmpty()) return false;
        String q = r.question().toLowerCase(Locale.ROOT);
        return KIT.matcher(q).find() || (REFINE.matcher(q).find() && prior(r).isPresent());
    }

    private static Optional<ChatRequest.Turn> prior(ChatRequest request) {
        return request.history().reversed().stream().filter(t -> "user".equals(t.role())
                && KIT.matcher(t.text().toLowerCase(Locale.ROOT)).find()).findFirst();
    }

    static Budget budget(ChatRequest r) {
        Budget b = Budget.from(r);
        if (b.amount() == null && requested(r) && REFINE.matcher(r.question().toLowerCase(Locale.ROOT)).find()) {
            for (var t : r.history().reversed()) {
                if (!"user".equals(t.role())) continue;
                var previous = Budget.from(new ChatRequest(t.text(), null, null, null, null, null));
                if (previous.amount() != null) return previous;
                if (KIT.matcher(t.text().toLowerCase(Locale.ROOT)).find()) break;
            }
        }
        return b;
    }

    static Result plan(ChatRequest request, List<Product> inventory, Budget limit, List<Long> priorities) {
        String q = request.question().toLowerCase(Locale.ROOT);
        if (!KIT.matcher(q).find()) {
            var previous = prior(request);
            if (previous.isPresent()) {
                int start = request.history().lastIndexOf(previous.get());
                q = request.history().subList(start, request.history().size()).stream()
                        .filter(t -> "user".equals(t.role())).map(ChatRequest.Turn::text)
                        .reduce("", (a,b) -> a + " " + b).toLowerCase(Locale.ROOT) + " " + q;
            }
        }
        boolean travel = q.matches("(?s).*\\b(travel|trip|portable|weekend|commute)\\b.*");
        boolean student = q.matches("(?s).*\\b(college|student|classes|study|school)\\b.*");
        boolean coding = q.matches("(?s).*\\b(coding|programming|developer|development|software)\\b.*");
        boolean fitness = q.matches("(?s).*\\b(yoga|sport|workout|gym|fitness)\\b.*");
        List<Option> options = new ArrayList<>();
        Set<String> wanted = new LinkedHashSet<>();
        for (var p : inventory) {
            String name = p.getName().toLowerCase(Locale.ROOT);
            String term = Pattern.quote(name);
            if (q.matches("(?s).*(?:without|remove|exclude|skip|already (?:own|have)|replace) (?:a |the |my )?" + term + ".*")) continue;
            boolean named = q.contains(name);
            if (named) wanted.add(p.getName());
            if (p.getQuantity() < 1 || !limit.fits(p.getPrice())) continue;
            int score = switch (name) {
                case "laptop" -> fitness ? 0 : travel && !coding ? 10 : 150;
                case "smartphone" -> travel ? 90 : 0;
                case "tablet" -> student && !coding ? 95 : travel ? 70 : 0;
                case "monitor" -> travel || fitness ? 0 : student ? 10 : 40;
                case "keyboard" -> travel || fitness ? 0 : student ? 8 : 22;
                case "mouse", "wireless optical mouse" -> travel || fitness ? 0 : 24;
                case "headphones", "wireless headphones" -> student || travel ? 38 : 18;
                case "usb drive" -> fitness ? 0 : 6;
                case "external hdd" -> travel || fitness ? 0 : 11;
                case "smart watch", "fitness yoga mat", "running shoes" -> fitness ? 48 : 0;
                case "everyday backpack", "stainless steel bottle" -> student || travel || fitness ? 26 : 0;
                case "led desk lamp", "ceramic coffee mug set" -> travel || fitness ? 0 : 15;
                case "portable bluetooth speaker" -> travel || fitness ? 12 : 0;
                default -> 0;
            };
            if (named) score += 1000;
            int rank = priorities.indexOf(p.getId());
            if (rank >= 0 && score > 0) score += Math.max(1, 8 - rank);
            if (score == 0) continue;
            String role = named ? name : switch(name) {
                case "laptop","tablet","smartphone" -> "device";
                case "usb drive","external hdd" -> "storage";
                default -> name;
            };
            options.add(new Option(p, role, score));
        }
        options.sort(Comparator.comparingInt(Option::weight).reversed());
        List<Choice> choices = new ArrayList<>();
        enumerate(options, 0, new HashSet<>(), new ArrayList<>(), 0, BigDecimal.ZERO, limit, choices);
        choices.sort(Comparator.comparingInt(Choice::score).reversed().thenComparing(Choice::total));
        Choice best = choices.getFirst();
        var alt = choices.stream().filter(c -> !c.items().isEmpty() && c.total().compareTo(best.total()) < 0
                && c.items().contains(best.items().getFirst())).findFirst().orElse(null);
        best.items().forEach(p -> wanted.remove(p.getName()));
        if (coding && best.items().stream().noneMatch(p -> p.getName().equalsIgnoreCase("Laptop"))
                && !q.matches("(?s).*(?:own|have|without|exclude|remove) (?:a |the |my )?laptop.*"))
            wanted.add("Laptop");
        var plan = new Plan(ids(best), best.total(), limit.amount(),
                limit.amount() == null ? null : limit.amount().subtract(best.total()),
                alt == null ? List.of() : ids(alt), alt == null ? null : alt.total(), List.copyOf(wanted));
        return new Result(plan, best.items());
    }

    private static List<Long> ids(Choice choice) {
        return choice.items().stream().map(Product::getId).toList();
    }

    private static void enumerate(List<Option> options, int i, Set<String> roles, List<Product> items,
                                  int score, BigDecimal total, Budget limit, List<Choice> out) {
        if (i == options.size() || items.size() == 6) {
            out.add(new Choice(List.copyOf(items), score, total));
            return;
        }
        enumerate(options, i + 1, roles, items, score, total, limit, out);
        var next = options.get(i);
        var cost = total.add(next.item().getPrice());
        if (!limit.fits(cost) || !roles.add(next.role())) return;
        items.add(next.item());
        enumerate(options, i + 1, roles, items, score + next.weight(), cost, limit, out);
        items.removeLast();
        roles.remove(next.role());
    }
}
