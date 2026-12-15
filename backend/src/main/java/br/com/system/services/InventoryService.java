package br.com.system.services;

import br.com.system.exception.InsufficientStockException;
import br.com.system.exception.BusinessException;
import br.com.system.exception.ConflictException;
import br.com.system.model.Product;
import br.com.system.repository.ProductRepository;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.stereotype.Service;

@Service
public class InventoryService {

    private final ProductRepository productRepository;

    private final StockNotificationService stockNotificationService;

    public InventoryService(ProductRepository productRepository, StockNotificationService stockNotificationService) {
        this.productRepository = productRepository;
        this.stockNotificationService = stockNotificationService;
    }

    @Transactional
    public void increase(Product product, int quantity) {
        if (quantity < 0) throw new BusinessException("Quantity must not be negative!");
        applyDelta(product, quantity);
    }

    @Transactional
    public void decrease(Product product, int quantity) {
        if (quantity < 0) throw new BusinessException("Quantity must not be negative!");
        applyDelta(product, -quantity);
    }

    @Transactional
    public int applyDelta(Product product, int delta) {
        int quantityBefore = lockAndReadCurrentQuantity(product);
        int updatedQuantity;
        try {
            updatedQuantity = Math.addExact(quantityBefore, delta);
        } catch (ArithmeticException exception) {
            throw new ConflictException("STOCK_QUANTITY_OUT_OF_RANGE",
                    "Stock quantity is outside the supported range.");
        }
        if (updatedQuantity < 0) {
            throw new InsufficientStockException(
                    "Insufficient stock for product: " + product.getName()
            );
        }

        persistQuantity(product, updatedQuantity);
        notifyTransition(product, quantityBefore, updatedQuantity);
        return quantityBefore;
    }

    @Transactional
    public int setQuantity(Product product, int quantity) {
        if (quantity < 0) throw new BusinessException("Stock quantity must not be negative!");
        int quantityBefore = lockAndReadCurrentQuantity(product);
        persistQuantity(product, quantity);
        notifyTransition(product, quantityBefore, quantity);
        return quantityBefore;
    }

    private int lockAndReadCurrentQuantity(Product product) {
        if (product.getId() == null || product.getCompany() == null) return product.getQuantity();
        return productRepository.findQuantityByIdAndCompanyIdForUpdate(
                        product.getId(), product.getCompany().getId())
                .orElseThrow(() -> new IllegalStateException("Product disappeared while updating stock!"));
    }

    private void persistQuantity(Product product, int quantity) {
        if (product.getId() == null || product.getCompany() == null) {
            product.setQuantity(quantity);
            productRepository.save(product);
            return;
        }
        productRepository.updateQuantity(product.getId(), product.getCompany().getId(), quantity);
    }

    private void notifyTransition(Product product, int before, int after) {
        if (product.getId() != null && product.getCompany() != null && stockNotificationService != null) {
            stockNotificationService.checkStockTransition(product, before, after);
        }
    }
}
