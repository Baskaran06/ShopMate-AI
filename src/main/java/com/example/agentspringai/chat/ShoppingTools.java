package com.example.agentspringai.chat;

import com.example.agentspringai.catalog.Product;
import org.springframework.ai.tool.annotation.Tool;
import org.springframework.ai.tool.annotation.ToolParam;

import java.util.*;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.function.Consumer;

/** Per-turn tools never have access to products outside the validated request. */
public final class ShoppingTools {
    private final CatalogGuide.Selection selection;
    private final Consumer<String> progress;
    private final AtomicInteger calls = new AtomicInteger();
    private volatile Decision decision;

    record Decision(List<Long> ids, String reason, boolean compare) {}

    ShoppingTools(CatalogGuide.Selection selection, Consumer<String> progress) {
        this.selection = selection;
        this.progress = progress;
    }

    Decision decision() { return decision; }

    @Tool(name="inspect_products", description="Inspect the current descriptions, prices and availability for selected catalog IDs.")
    public List<Product> inspect(@ToolParam(description="One or more IDs from this turn's inventory") List<Long> ids) {
        check(ids);
        progress.accept("Checking specifications and stock");
        return selection.candidates().stream().filter(p -> ids.contains(p.getId())).toList();
    }

    @Tool(name="recommend_products", returnDirect=true,
            description="Finish with ranked products, a comparison or an empty list when none fit. Never call for a bundle.")
    public String recommend(@ToolParam(description="Up to four eligible product IDs, best match first") List<Long> ids,
                            @ToolParam(description="Short shopping advice in the requested language without numbers, prices, URLs or stock claims") String reason,
                            @ToolParam(description="True if the customer wants a price comparison") boolean compare) {
        if (selection.bundle()) throw new IllegalArgumentException("Use plan_bundle");
        check(ids);
        progress.accept(compare ? "Comparing current prices" : "Checking recommended products");
        decision = new Decision(ids.stream().distinct().limit(4).toList(), reason, compare);
        return "Selection received";
    }

    @Tool(name="plan_bundle", returnDirect=true,
            description="Finish a bundle request. The server calculates the optimum affordable combination.")
    public String bundle(@ToolParam(description="Catalog IDs ranked by importance to this specific use case") List<Long> ids) {
        if (!selection.bundle()) throw new IllegalArgumentException("Use recommend_products");
        check(ids);
        progress.accept("Ranking products for your setup");
        decision = new Decision(ids.stream().distinct().toList(), "", false);
        return "Priorities received";
    }

    private void check(List<Long> ids) {
        if (calls.incrementAndGet() > 4 || ids == null || ids.size() > 10 ||
                !selection.candidates().stream().map(Product::getId).toList().containsAll(ids))
            throw new IllegalArgumentException("Choose only listed IDs within the tool limit.");
    }
}
