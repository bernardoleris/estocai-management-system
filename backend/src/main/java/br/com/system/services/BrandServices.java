package br.com.system.services;

import br.com.system.data.dto.request.BrandRequestDTO;
import br.com.system.data.dto.response.BrandResponseDTO;
import br.com.system.exception.DuplicateResourceException;
import br.com.system.exception.ConflictException;
import br.com.system.exception.ResourceNotFoundException;
import br.com.system.mapper.ObjectMapper;
import br.com.system.model.Brand;
import br.com.system.repository.BrandRepository;
import br.com.system.repository.CompanyRepository;
import br.com.system.repository.ProductRepository;
import br.com.system.security.CurrentCompany;
import br.com.system.security.OperationAuthorization;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.logging.Logger;

@Service
@Transactional(readOnly = true)
public class BrandServices {
    private final Logger logger = Logger.getLogger(BrandServices.class.getName());

    private final BrandRepository brandRepository;

    private final CompanyRepository companyRepository;

    private final CurrentCompany currentCompany;
    private final ProductRepository productRepository;

    public BrandServices(
            BrandRepository brandRepository,
            CompanyRepository companyRepository,
            CurrentCompany currentCompany,
            ProductRepository productRepository) {
        this.brandRepository = brandRepository;
        this.companyRepository = companyRepository;
        this.currentCompany = currentCompany;
        this.productRepository = productRepository;
    }

    public List<BrandResponseDTO> findAll() {
        logger.info("Finding brands!");

        return ObjectMapper.parseListObjects(
                brandRepository.findAllByCompanyId(currentCompany.getId()),
                BrandResponseDTO.class
        );
    }

    public List<BrandResponseDTO> findActive() {
        return ObjectMapper.parseListObjects(
                brandRepository.findAllByCompanyIdAndActiveTrue(currentCompany.getId()),
                BrandResponseDTO.class);
    }

    public BrandResponseDTO findById(Long id) {
        logger.info("Finding one brand!");

        return ObjectMapper.parseObject(findEntityById(id), BrandResponseDTO.class);
    }

    @Transactional
    public BrandResponseDTO create(BrandRequestDTO brand) {
        logger.info("Creating one brand!");

        String name = normalizeName(brand.getName());
        Long companyId = currentCompany.getId();
        if (brandRepository.existsByCompanyIdAndNameIgnoreCase(companyId, name)) {
            throw new DuplicateResourceException("Brand name already registered!");
        }

        Brand entity = ObjectMapper.parseObject(brand, Brand.class);
        entity.setName(name);
        entity.setCompany(companyRepository.getReferenceById(companyId));

        return ObjectMapper.parseObject(brandRepository.save(entity), BrandResponseDTO.class);
    }

    @Transactional
    public BrandResponseDTO update(Long id, BrandRequestDTO brand) {
        logger.info("Updating one brand!");

        Brand entity = findEntityById(id);

        String name = normalizeName(brand.getName());
        if (brandRepository.existsByCompanyIdAndNameIgnoreCaseAndIdNot(currentCompany.getId(), name, id)) {
            throw new DuplicateResourceException("Brand name already registered!");
        }

        entity.setName(name);

        return ObjectMapper.parseObject(brandRepository.save(entity), BrandResponseDTO.class);
    }

    @Transactional
    public void delete(Long id) {
        OperationAuthorization.requireOwnerOrAdmin();
        logger.info("Deleting one brand!");

        Brand entity = brandRepository.findByIdAndCompanyIdForUpdate(id, currentCompany.getId())
                .orElseThrow(() -> new ResourceNotFoundException("No brand found for this ID!"));
        ensureNoProductReferences(entity.getId());
        brandRepository.delete(entity);
    }

    @Transactional
    public void toggleActive(Long id) {
        OperationAuthorization.requireOwnerOrAdmin();
        Brand entity = brandRepository.findByIdAndCompanyIdForUpdate(id, currentCompany.getId())
                .orElseThrow(() -> new ResourceNotFoundException("No brand found for this ID!"));
        ensureNoProductReferences(entity.getId());
        entity.setActive(!Boolean.TRUE.equals(entity.getActive()));
        brandRepository.save(entity);
    }

    private void ensureNoProductReferences(Long brandId) {
        Long companyId = currentCompany.getId();
        if (productRepository.existsByBrandIdAndCompanyIdNot(brandId, companyId)) {
            throw new ConflictException("BRAND_DATA_INTEGRITY_CONFLICT", "Brand has product references outside the active company and cannot be changed.");
        }
        if (productRepository.existsByCompanyIdAndBrandId(companyId, brandId)) {
            throw new ConflictException("BRAND_HAS_PRODUCTS", "Reclassify or remove linked products before deactivating or deleting this brand.");
        }
    }

    private String normalizeName(String name) {
        return name.strip();
    }

    private Brand findEntityById(Long id) {
        return brandRepository.findByIdAndCompanyId(id, currentCompany.getId())
                .orElseThrow(() -> new ResourceNotFoundException("No brand found for this ID!"));
    }
}
