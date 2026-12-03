package br.com.system.services;

import br.com.system.exception.InsufficientStockException;
import br.com.system.model.Product;
import br.com.system.repository.ProductRepository;
import jakarta.persistence.EntityManager;
import jakarta.persistence.LockModeType;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.stereotype.Service;

@Service
public class InventoryService {

    private final ProductRepository productRepository;

    private final StockNotificationService stockNotificationService;
    private final EntityManager entityManager;

    public InventoryService(ProductRepository productRepository, StockNotificationService stockNotificationService,
                            EntityManager entityManager) {
        this.productRepository = productRepository;
        this.stockNotificationService = stockNotificationService;
        this.entityManager = entityManager;
    }

    @Transactional
    public void increase(Product product, int quantity) {
        product = lockAndRefresh(product);
        int quantityBefore = product.getQuantity();
        product.setQuantity(quantityBefore + quantity);
        productRepository.save(product);
        notifyTransition(product, quantityBefore, product.getQuantity());
    }

    @Transactional
    public void decrease(Product product, int quantity) {
        product = lockAndRefresh(product);
        int quantityBefore = product.getQuantity();
        int updatedQuantity = quantityBefore - quantity;
        if (updatedQuantity < 0) {
            throw new InsufficientStockException(
                    "Insufficient stock for product: " + product.getName()
            );
        }

        product.setQuantity(updatedQuantity);
        productRepository.save(product);
        notifyTransition(product, quantityBefore, updatedQuantity);
    }

    @Transactional
    public int setQuantity(Product product, int quantity) {
        product = lockAndRefresh(product);
        int quantityBefore = product.getQuantity();
        product.setQuantity(quantity);
        productRepository.save(product);
        notifyTransition(product, quantityBefore, quantity);
        return quantityBefore;
    }

    private Product lockAndRefresh(Product product) {
        if (product.getId() == null || product.getCompany() == null || entityManager == null) return product;
        Product locked = productRepository.findByIdAndCompanyIdForUpdate(product.getId(), product.getCompany().getId())
                .orElseThrow(() -> new IllegalStateException("Product disappeared while updating stock!"));
        entityManager.refresh(locked, LockModeType.PESSIMISTIC_WRITE);
        return locked;
    }

    private void notifyTransition(Product product, int before, int after) {
        if (product.getId() != null && product.getCompany() != null && stockNotificationService != null) {
            stockNotificationService.checkStockTransition(product, before, after);
        }
    }
}
