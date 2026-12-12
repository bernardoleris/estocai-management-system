package br.com.system.repository;

import br.com.system.model.Product;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.repository.query.Param;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.Lock;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

public interface ProductRepository extends JpaRepository<Product, Long> {
    Page<Product> findByCompanyId(Long companyId, Pageable pageable);

    Page<Product> findByCompanyIdAndActiveTrue(Long companyId, Pageable pageable);

    Page<Product> findByCompanyIdAndCategoryIdAndActiveTrue(Long companyId, Long categoryId, Pageable pageable);

    Page<Product> findByCompanyIdAndBrandIdAndActiveTrue(Long companyId, Long brandId, Pageable pageable);

    Page<Product> findByCompanyIdAndSupplierIdAndActiveTrue(Long companyId, Long supplierId, Pageable pageable);

    Optional<Product> findByIdAndCompanyId(Long id, Long companyId);

    @Modifying(flushAutomatically = true)
    @Query("UPDATE Product p SET p.supplier = null WHERE p.company.id = :companyId AND p.supplier.id = :supplierId")
    int clearSupplierForCompany(@Param("companyId") Long companyId, @Param("supplierId") Long supplierId);

    boolean existsByCompanyIdAndCategoryId(Long companyId, Long categoryId);

    boolean existsByCompanyIdAndBrandId(Long companyId, Long brandId);

    boolean existsBySupplierIdAndCompanyIdNot(Long supplierId, Long companyId);

    boolean existsByCategoryIdAndCompanyIdNot(Long categoryId, Long companyId);

    boolean existsByBrandIdAndCompanyIdNot(Long brandId, Long companyId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT product FROM Product product WHERE product.id = :id AND product.company.id = :companyId")
    Optional<Product> findByIdAndCompanyIdForUpdate(@Param("id") Long id, @Param("companyId") Long companyId);

    Optional<Product> findByCompanyIdAndBarcode(Long companyId, String barcode);

    boolean existsByCompanyIdAndBarcode(Long companyId, String barcode);

    boolean existsByCompanyIdAndBarcodeAndIdNot(Long companyId, String barcode, Long id);

    // Active products without a completed sale in the selected range.
    @Query("SELECT p FROM Product p WHERE p.company.id = :companyId AND p.active = true " +
            "AND NOT EXISTS (SELECT si.id FROM SaleItem si " +
            "WHERE si.product.id = p.id AND si.sale.company.id = :companyId " +
            "AND si.sale.status = 'COMPLETED' AND si.sale.date BETWEEN :start AND :end)")
    List<Product> findActiveProductsWithoutCompletedSales(
            @Param("companyId") Long companyId,
            @Param("start") LocalDateTime start,
            @Param("end") LocalDateTime end);
}
