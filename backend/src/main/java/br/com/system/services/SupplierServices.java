package br.com.system.services;

import br.com.system.data.dto.request.SupplierRequestDTO;
import br.com.system.data.dto.response.SupplierResponseDTO;
import br.com.system.exception.DuplicateResourceException;
import br.com.system.exception.ConflictException;
import br.com.system.exception.ResourceNotFoundException;
import br.com.system.mapper.ObjectMapper;
import br.com.system.repository.CompanyRepository;
import br.com.system.repository.ProductRepository;
import br.com.system.model.Supplier;
import br.com.system.repository.StockMovementRepository;
import br.com.system.repository.SupplierRepository;
import br.com.system.security.CurrentCompany;
import br.com.system.security.OperationAuthorization;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.util.logging.Logger;

@Service
public class SupplierServices {

    private final Logger logger = Logger.getLogger(SupplierServices.class.getName());

    private final SupplierRepository supplierRepository;

    private final CompanyRepository companyRepository;

    private final CurrentCompany currentCompany;
    private final ProductRepository productRepository;
    private final StockMovementRepository stockMovementRepository;

    public SupplierServices(
            SupplierRepository supplierRepository,
            CompanyRepository companyRepository,
            CurrentCompany currentCompany,
            ProductRepository productRepository,
            StockMovementRepository stockMovementRepository) {
        this.supplierRepository = supplierRepository;
        this.companyRepository = companyRepository;
        this.currentCompany = currentCompany;
        this.productRepository = productRepository;
        this.stockMovementRepository = stockMovementRepository;
    }

    public Page<SupplierResponseDTO> findAll(Pageable pageable) {
        logger.info("Finding all suppliers!");

        return supplierRepository.findByCompanyId(currentCompany.getId(), pageable)
                .map(supplier -> ObjectMapper.parseObject(supplier, SupplierResponseDTO.class));
    }

    public Page<SupplierResponseDTO> findAllActive(Pageable pageable) {
        logger.info("Finding all active suppliers!");

        return supplierRepository.findByCompanyIdAndActiveTrue(currentCompany.getId(), pageable)
                .map(supplier -> ObjectMapper.parseObject(supplier, SupplierResponseDTO.class));
    }

    public Page<SupplierResponseDTO> findAllDisabled(Pageable pageable) {
        logger.info("Finding all disabled suppliers!");

        return supplierRepository.findByCompanyIdAndActiveFalse(currentCompany.getId(), pageable)
                .map(supplier -> ObjectMapper.parseObject(supplier, SupplierResponseDTO.class));
    }

    public SupplierResponseDTO findById(Long id) {
        logger.info("Finding one supplier!");

        Supplier entity = findEntityById(id);

        return ObjectMapper.parseObject(entity, SupplierResponseDTO.class);
    }

    public SupplierResponseDTO create(SupplierRequestDTO dto) {
        logger.info("Creating one supplier!");

        Long companyId = currentCompany.getId();
        if (supplierRepository.existsByCompanyIdAndCnpj(companyId, dto.getCnpj())) {
            throw new DuplicateResourceException("CNPJ already registered!");
        }

        Supplier entity = new Supplier();
        setSupplierFields(entity, dto);
        entity.setCompany(companyRepository.getReferenceById(companyId));

        return ObjectMapper.parseObject(supplierRepository.save(entity), SupplierResponseDTO.class);
    }

    public SupplierResponseDTO update(Long id, SupplierRequestDTO dto) {
        logger.info("Updating one supplier!");

        Supplier entity = findEntityById(id);

        if (supplierRepository.existsByCompanyIdAndCnpjAndIdNot(currentCompany.getId(), dto.getCnpj(), id)) {
            throw new DuplicateResourceException("CNPJ already registered!");
        }

        setSupplierFields(entity, dto);

        return ObjectMapper.parseObject(supplierRepository.save(entity), SupplierResponseDTO.class);
    }

    @Transactional
    public void toggleActive(Long id) {
        OperationAuthorization.requireOwnerOrAdmin();
        logger.info("Toggling active status of supplier!");

        Supplier entity = findEntityById(id);
        entity.setActive(!entity.getActive());
        supplierRepository.save(entity);
    }

    @Transactional
    public void delete(Long id) {
        OperationAuthorization.requireOwnerOrAdmin();
        Long companyId = currentCompany.getId();
        Supplier supplier = supplierRepository.findByIdAndCompanyIdForUpdate(id, companyId)
                .orElseThrow(() -> new ResourceNotFoundException("No supplier found for this ID!"));

        if (stockMovementRepository.existsBySupplierIdAndCompanyIdNot(id, companyId)) {
            throw new ConflictException("SUPPLIER_DATA_INTEGRITY_CONFLICT", "Supplier has stock movement references outside the active company and cannot be deleted.");
        }
        if (stockMovementRepository.existsBySupplierIdAndCompanyId(id, companyId)) {
            throw new ConflictException("SUPPLIER_HAS_MOVEMENT_HISTORY", "Supplier has stock movement history and cannot be deleted; deactivate it instead.");
        }
        if (productRepository.existsBySupplierIdAndCompanyIdNot(id, companyId)) {
            throw new ConflictException("SUPPLIER_DATA_INTEGRITY_CONFLICT", "Supplier has product references outside the active company and cannot be deleted.");
        }

        productRepository.clearSupplierForCompany(companyId, id);
        supplierRepository.delete(supplier);
    }

    // ─── Métodos internos ────────────────────────────────────────────────────

    private Supplier findEntityById(Long id) {
        return supplierRepository.findByIdAndCompanyId(id, currentCompany.getId())
                .orElseThrow(() -> new ResourceNotFoundException("No supplier found for this ID!"));
    }

    private void setSupplierFields(Supplier entity, SupplierRequestDTO dto) {
        entity.setTradeName(dto.getTradeName());
        entity.setCnpj(dto.getCnpj());
        entity.setPhone(dto.getPhone());
        entity.setEmail(dto.getEmail());
    }
}
