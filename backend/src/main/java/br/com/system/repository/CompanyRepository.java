package br.com.system.repository;

import br.com.system.model.Company;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Optional;

public interface CompanyRepository extends JpaRepository<Company, Long> {
    @Query(value = "SELECT last_sale_number FROM company WHERE id = :id FOR UPDATE", nativeQuery = true)
    Optional<Long> findLastSaleNumberByIdForUpdate(@Param("id") Long id);

    @Query(value = "SELECT id FROM company WHERE id = :id FOR SHARE", nativeQuery = true)
    Optional<Long> lockCompanyForProductCatalogUpdate(@Param("id") Long id);

    Optional<Company> findBySlug(String slug);

    boolean existsBySlug(String slug);

    boolean existsByDocumentNumber(String documentNumber);

    boolean existsByDocumentNumberAndIdNot(String documentNumber, Long id);
}
