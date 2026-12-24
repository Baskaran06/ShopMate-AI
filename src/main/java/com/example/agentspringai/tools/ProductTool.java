package com.example.agentspringai.tools;

import com.example.agentspringai.catalog.Product;
import com.example.agentspringai.catalog.ProductCatalogService;
import org.springaicommunity.mcp.annotation.McpTool;
import org.springaicommunity.mcp.annotation.McpToolParam;
import org.springframework.ai.tool.annotation.Tool;
import org.springframework.ai.tool.annotation.ToolParam;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.Optional;

@Component
public class ProductTool {
    private final ProductCatalogService catalog;

    public ProductTool(ProductCatalogService catalog) {
        this.catalog = catalog;
    }

    @Tool(name = "search_products", description = "Search the local product catalog by product name or category. Leave query blank to list all available products.")
    @McpTool(name = "search_products", description = "Search the local product catalog by product name or category. Leave query blank to list all available products.")
    public List<Product> searchProducts(
            @ToolParam(description = "Optional product name or category to search for", required = false)
            @McpToolParam(description = "Optional product name or category. Leave blank to list all products.", required = false)
            String query) {
        return catalog.search(query);
    }

    @Tool(name = "get_product_details", description = "Fetch complete details for one catalog product by its ID.")
    @McpTool(name = "get_product_details", description = "Fetch complete details for one catalog product by its ID.")
    public Product getProductDetails(
            @ToolParam(description = "The product ID returned by search_products")
            @McpToolParam(description = "The product ID returned by search_products")
            Long productId) {
        Optional<Product> product = catalog.findById(productId);
        return product.orElse(null);
    }
}
