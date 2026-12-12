package br.com.system.repository;

import br.com.system.model.Alert;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface AlertRepository extends JpaRepository<Alert, Long> {
    List<Alert> findByCompanyId(Long companyId);

    List<Alert> findByCompanyIdAndActiveTrue(Long companyId);

    List<Alert> findByCompanyIdAndProductIdAndActiveTrue(Long companyId, Long productId);

    @Lock(LockModeType.PESSIMISTIC_READ)
    @Query("SELECT alert FROM Alert alert WHERE alert.company.id = :companyId " +
            "AND alert.product.id = :productId AND alert.active = true")
    List<Alert> findActiveRulesForStockChange(
            @Param("companyId") Long companyId,
            @Param("productId") Long productId);

    List<Alert> findByCompanyIdAndCreatedByIdAndActiveTrue(Long companyId, Long adminId);

    Optional<Alert> findByIdAndCompanyId(Long id, Long companyId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT alert FROM Alert alert WHERE alert.id = :id AND alert.company.id = :companyId")
    Optional<Alert> findByIdAndCompanyIdForUpdate(
            @Param("id") Long id,
            @Param("companyId") Long companyId);

    @Query("SELECT alert.product.id FROM Alert alert WHERE alert.id = :id AND alert.company.id = :companyId")
    Optional<Long> findProductIdByIdAndCompanyId(
            @Param("id") Long id,
            @Param("companyId") Long companyId);

    boolean existsByCompanyIdAndProductId(Long companyId, Long productId);

    boolean existsByProductIdAndCompanyIdNot(Long productId, Long companyId);
}
