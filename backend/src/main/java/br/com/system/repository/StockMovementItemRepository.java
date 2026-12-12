package br.com.system.repository;

import br.com.system.model.StockMovementItem;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.data.jpa.repository.JpaRepository;

public interface StockMovementItemRepository extends JpaRepository<StockMovementItem, Long> {
    @Query("SELECT CASE WHEN COUNT(item) > 0 THEN true ELSE false END FROM StockMovementItem item " +
            "WHERE item.product.id = :productId AND item.stockMovement.company.id = :companyId")
    boolean existsByProductIdAndCompanyId(@Param("productId") Long productId, @Param("companyId") Long companyId);

    @Query("SELECT CASE WHEN COUNT(item) > 0 THEN true ELSE false END FROM StockMovementItem item " +
            "WHERE item.product.id = :productId AND item.stockMovement.company.id <> :companyId")
    boolean existsByProductIdAndCompanyIdNot(@Param("productId") Long productId, @Param("companyId") Long companyId);
}
