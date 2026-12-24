package com.example.agentspringai.catalog;

import org.springframework.boot.CommandLineRunner;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.util.List;

@Component
public class ProductCatalogInitializer implements CommandLineRunner {
    private final ProductRepository products;
    private final ProductCatalogVectorIndexer vectorIndexer;

    public ProductCatalogInitializer(ProductRepository products, ProductCatalogVectorIndexer vectorIndexer) {
        this.products = products;
        this.vectorIndexer = vectorIndexer;
    }

    @Override
    public void run(String... args) {
        if (products.count() > 0) {
            vectorIndexer.index(products.findAll());
            return;
        }
        vectorIndexer.index(products.saveAll(List.of(
                new Product("Laptop", "Electronics", "Dell Inspiron 15 Laptop", new BigDecimal("55000"), 10),
                new Product("Smartphone", "Electronics", "Samsung Galaxy Smartphone", new BigDecimal("25000"), 20),
                new Product("Headphones", "Accessories", "Wireless Bluetooth Headphones", new BigDecimal("1999"), 30),
                new Product("Keyboard", "Accessories", "Mechanical Gaming Keyboard", new BigDecimal("2500"), 15),
                new Product("Mouse", "Accessories", "Wireless Optical Mouse", new BigDecimal("799"), 40),
                new Product("Monitor", "Electronics", "24-inch Full HD Monitor", new BigDecimal("12000"), 8),
                new Product("Tablet", "Electronics", "Android Tablet 10-inch", new BigDecimal("18000"), 12),
                new Product("Smart Watch", "Wearables", "Fitness Tracking Smart Watch", new BigDecimal("3500"), 25),
                new Product("USB Drive", "Storage", "64GB USB 3.0 Pen Drive", new BigDecimal("599"), 50),
                new Product("External HDD", "Storage", "1TB External Hard Disk", new BigDecimal("4500"), 10)
        )));
    }
}
