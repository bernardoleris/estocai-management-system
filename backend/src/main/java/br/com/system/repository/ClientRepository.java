package br.com.system.repository;

import br.com.system.model.Client;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Optional;

public interface ClientRepository extends JpaRepository<Client, Long> {
    Page<Client> findByCompanyId(Long companyId, Pageable pageable);

    Optional<Client> findByIdAndCompanyId(Long id, Long companyId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT c FROM Client c WHERE c.id = :id AND c.company.id = :companyId")
    Optional<Client> findByIdAndCompanyIdForUpdate(@Param("id") Long id, @Param("companyId") Long companyId);

    boolean existsByCompanyIdAndDocumentNumber(Long companyId, String documentNumber);

    boolean existsByCompanyIdAndDocumentNumberAndIdNot(Long companyId, String documentNumber, Long id);

    boolean existsByCompanyIdAndEmail(Long companyId, String email);

    boolean existsByCompanyIdAndEmailAndIdNot(Long companyId, String email, Long id);
}
