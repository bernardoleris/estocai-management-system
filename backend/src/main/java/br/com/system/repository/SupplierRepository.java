package br.com.system.repository;

import br.com.system.model.Supplier;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Optional;

public interface SupplierRepository extends JpaRepository<Supplier, Long> {
    Page<Supplier> findByCompanyId(Long companyId, Pageable pageable);

    Page<Supplier> findByCompanyIdAndActiveTrue(Long companyId, Pageable pageable);

    Page<Supplier> findByCompanyIdAndActiveFalse(Long companyId, Pageable pageable);

    Optional<Supplier> findByIdAndCompanyId(Long id, Long companyId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT s FROM Supplier s WHERE s.id = :id AND s.company.id = :companyId")
    Optional<Supplier> findByIdAndCompanyIdForUpdate(@Param("id") Long id, @Param("companyId") Long companyId);

    boolean existsByCompanyIdAndCnpj(Long companyId, String cnpj);

    boolean existsByCompanyIdAndCnpjAndIdNot(Long companyId, String cnpj, Long id);
}
