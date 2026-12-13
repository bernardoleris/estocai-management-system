package br.com.system.repository;

import br.com.system.enums.MovementType;
import br.com.system.model.StockMovement;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import jakarta.persistence.LockModeType;

import java.util.Optional;

public interface StockMovementRepository extends JpaRepository<StockMovement, Long> {
    Page<StockMovement> findByCompanyId(Long companyId, Pageable pageable);
    Page<StockMovement> findByCompanyIdAndAdminId(Long companyId, Long adminId, Pageable pageable);
    Page<StockMovement> findByCompanyIdAndSupplierId(Long companyId, Long supplierId, Pageable pageable);
    Page<StockMovement> findByCompanyIdAndType(Long companyId, MovementType type, Pageable pageable);
    Optional<StockMovement> findByIdAndCompanyId(Long id, Long companyId);
    Optional<StockMovement> findBySaleIdAndCompanyId(Long saleId, Long companyId);

    boolean existsBySaleIdAndCompanyId(Long saleId, Long companyId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT movement FROM StockMovement movement WHERE movement.id = :id AND movement.company.id = :companyId")
    Optional<StockMovement> findByIdAndCompanyIdForUpdate(
            @Param("id") Long id, @Param("companyId") Long companyId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT movement FROM StockMovement movement WHERE movement.sale.id = :saleId AND movement.company.id = :companyId")
    Optional<StockMovement> findBySaleIdAndCompanyIdForUpdate(
            @Param("saleId") Long saleId, @Param("companyId") Long companyId);

    boolean existsByReversesMovementIdAndCompanyId(Long reversesMovementId, Long companyId);

    boolean existsBySupplierIdAndCompanyId(Long supplierId, Long companyId);

    boolean existsBySupplierIdAndCompanyIdNot(Long supplierId, Long companyId);
}
