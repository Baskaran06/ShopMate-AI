package com.example.agentspringai.catalog;

import org.springframework.ai.document.Document;
import org.springframework.ai.vectorstore.VectorStore;
import org.springframework.ai.vectorstore.SearchRequest;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.UUID;
import java.nio.charset.StandardCharsets;

/** Keeps the semantic catalog index in sync when pgvector is enabled. */
@Service
public class ProductCatalogVectorIndexer {
    private final ObjectProvider<VectorStore> vectorStores;
    private final boolean enabled;

    public ProductCatalogVectorIndexer(
            ObjectProvider<VectorStore> vectorStores,
            @Value("${shopmate.rag.pgvector.enabled:false}") boolean enabled) {
        this.vectorStores = vectorStores;
        this.enabled = enabled;
    }

    public void index(List<Product> products) {
        if (!enabled || products.isEmpty()) return;
        try {
            VectorStore store = vectorStores.getObject();
            store.add(products.stream().map(p -> new Document(
                    UUID.nameUUIDFromBytes(("shopmate:" + p.getId()).getBytes(StandardCharsets.UTF_8)).toString(),
                    catalogText(p), java.util.Map.of("productId", p.getId(), "source", "shopmate"))).toList());
        } catch (RuntimeException e) {
            LoggerFactory.getLogger(getClass()).warn("Vector indexing unavailable ({})", e.getClass().getSimpleName());
        }
    }

    public List<Long> retrieve(String query) {
        if (!enabled || query == null || query.isBlank()) return List.of();
        try {
            return vectorStores.getObject().similaritySearch(SearchRequest.builder().query(query)
                    .filterExpression("source == 'shopmate'").topK(4).similarityThreshold(0.35).build()).stream()
                    .map(doc -> Long.valueOf(doc.getMetadata().get("productId").toString())).distinct().toList();
        } catch (RuntimeException e) {
            LoggerFactory.getLogger(getClass()).warn("Using keyword search ({})", e.getClass().getSimpleName());
            return List.of();
        }
    }

    private String catalogText(Product product) {
        return "Product: " + product.getName() + ". Category: " + product.getCategory()
                + ". Description: " + product.getDescription();
    }
}
