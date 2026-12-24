package com.example.agentspringai.catalog;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Optional;

@Service
@Transactional(readOnly = true)
public class ProductCatalogService {
    private final ProductRepository products;

    public ProductCatalogService(ProductRepository products) {
        this.products = products;
    }

    public List<Product> search(String query) {
        if (query == null || query.isBlank()) return products.findAll();
        return products.findByNameContainingIgnoreCaseOrCategoryContainingIgnoreCase(query.trim(), query.trim());
    }

    public Optional<Product> findById(Long id) {
        return id == null ? Optional.empty() : products.findById(id);
    }
}
