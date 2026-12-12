package br.com.system.services;

import br.com.system.data.dto.request.CategoryRequestDTO;
import br.com.system.data.dto.response.CategoryResponseDTO;
import br.com.system.exception.DuplicateResourceException;
import br.com.system.exception.ConflictException;
import br.com.system.exception.ResourceNotFoundException;
import br.com.system.mapper.ObjectMapper;
import br.com.system.model.Category;
import br.com.system.repository.CompanyRepository;
import br.com.system.repository.CategoryRepository;
import br.com.system.repository.ProductRepository;
import br.com.system.security.CurrentCompany;
import br.com.system.security.OperationAuthorization;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.logging.Logger;

@Service
@Transactional(readOnly = true)
public class CategoryServices {
    private final Logger logger = Logger.getLogger(CategoryServices.class.getName());

    private final CategoryRepository categoryRepository;

    private final CompanyRepository companyRepository;

    private final CurrentCompany currentCompany;
    private final ProductRepository productRepository;

    public CategoryServices(
            CategoryRepository categoryRepository,
            CompanyRepository companyRepository,
            CurrentCompany currentCompany,
            ProductRepository productRepository) {
        this.categoryRepository = categoryRepository;
        this.companyRepository = companyRepository;
        this.currentCompany = currentCompany;
        this.productRepository = productRepository;
    }

    public List<CategoryResponseDTO> findAll() {
        logger.info("Finding categories!");

        return ObjectMapper.parseListObjects(
                categoryRepository.findAllByCompanyId(currentCompany.getId()),
                CategoryResponseDTO.class
        );
    }

    public List<CategoryResponseDTO> findActive() {
        return ObjectMapper.parseListObjects(
                categoryRepository.findAllByCompanyIdAndActiveTrue(currentCompany.getId()),
                CategoryResponseDTO.class);
    }

    public CategoryResponseDTO findById(Long id) {
        logger.info("Finding one category!");

        return ObjectMapper.parseObject(findEntityById(id), CategoryResponseDTO.class);
    }

    @Transactional
    public CategoryResponseDTO create(CategoryRequestDTO category) {
        logger.info("Creating one category!");

        String name = normalizeName(category.getName());
        Long companyId = currentCompany.getId();
        if (categoryRepository.existsByCompanyIdAndNameIgnoreCase(companyId, name)) {
            throw new DuplicateResourceException("Category name already registered!");
        }

        Category entity = ObjectMapper.parseObject(category, Category.class);
        entity.setName(name);
        entity.setCompany(companyRepository.getReferenceById(companyId));

        return ObjectMapper.parseObject(categoryRepository.save(entity), CategoryResponseDTO.class);
    }

    @Transactional
    public CategoryResponseDTO update(Long id, CategoryRequestDTO category) {
        logger.info("Updating one category!");

        Category entity = findEntityById(id);

        String name = normalizeName(category.getName());
        if (categoryRepository.existsByCompanyIdAndNameIgnoreCaseAndIdNot(currentCompany.getId(), name, id)) {
            throw new DuplicateResourceException("Category name already registered!");
        }

        entity.setName(name);

        return ObjectMapper.parseObject(categoryRepository.save(entity), CategoryResponseDTO.class);
    }

    @Transactional
    public void delete(Long id) {
        OperationAuthorization.requireOwnerOrAdmin();
        logger.info("Deleting one category!");

        Category entity = categoryRepository.findByIdAndCompanyIdForUpdate(id, currentCompany.getId())
                .orElseThrow(() -> new ResourceNotFoundException("No category found for this ID!"));
        ensureNoProductReferences(entity.getId());
        categoryRepository.delete(entity);
    }

    @Transactional
    public void toggleActive(Long id) {
        OperationAuthorization.requireOwnerOrAdmin();
        Category entity = categoryRepository.findByIdAndCompanyIdForUpdate(id, currentCompany.getId())
                .orElseThrow(() -> new ResourceNotFoundException("No category found for this ID!"));
        ensureNoProductReferences(entity.getId());
        entity.setActive(!Boolean.TRUE.equals(entity.getActive()));
        categoryRepository.save(entity);
    }

    private void ensureNoProductReferences(Long categoryId) {
        Long companyId = currentCompany.getId();
        if (productRepository.existsByCategoryIdAndCompanyIdNot(categoryId, companyId)) {
            throw new ConflictException("CATEGORY_DATA_INTEGRITY_CONFLICT", "Category has product references outside the active company and cannot be changed.");
        }
        if (productRepository.existsByCompanyIdAndCategoryId(companyId, categoryId)) {
            throw new ConflictException("CATEGORY_HAS_PRODUCTS", "Reclassify or remove linked products before deactivating or deleting this category.");
        }
    }

    private String normalizeName(String name) {
        return name.strip();
    }

    private Category findEntityById(Long id) {
        return categoryRepository.findByIdAndCompanyId(id, currentCompany.getId())
                .orElseThrow(() -> new ResourceNotFoundException("No category found for this ID!"));
    }
}
