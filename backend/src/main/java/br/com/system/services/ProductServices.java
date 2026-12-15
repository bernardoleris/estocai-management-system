package br.com.system.services;

import br.com.system.data.dto.request.ProductRequestDTO;
import br.com.system.data.dto.response.ProductResponseDTO;
import br.com.system.exception.BusinessException;
import br.com.system.exception.ConflictException;
import br.com.system.exception.DuplicateResourceException;
import br.com.system.exception.ResourceNotFoundException;
import br.com.system.model.Brand;
import br.com.system.model.Category;
import br.com.system.model.Product;
import br.com.system.model.Supplier;
import br.com.system.repository.*;
import br.com.system.security.CurrentCompany;
import br.com.system.security.OperationAuthorization;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.logging.Logger;

@Service
public class ProductServices {
    private final Logger logger = Logger.getLogger(ProductServices.class.getName());

    private final ProductRepository productRepository;

    private final CompanyRepository companyRepository;

    private final CurrentCompany currentCompany;

    private final CategoryRepository categoryRepository;

    private final BrandRepository brandRepository;

    private final SupplierRepository supplierRepository;

    private final SaleItemRepository saleItemRepository;

    private final StockMovementItemRepository stockMovementItemRepository;

    private final AlertRepository alertRepository;

    public ProductServices(ProductRepository productRepository, CompanyRepository companyRepository,
                           CurrentCompany currentCompany, CategoryRepository categoryRepository,
                           BrandRepository brandRepository, SupplierRepository supplierRepository,
                           SaleItemRepository saleItemRepository,
                           StockMovementItemRepository stockMovementItemRepository,
                           AlertRepository alertRepository) {
        this.productRepository = productRepository;
        this.companyRepository = companyRepository;
        this.currentCompany = currentCompany;
        this.categoryRepository = categoryRepository;
        this.brandRepository = brandRepository;
        this.supplierRepository = supplierRepository;
        this.saleItemRepository = saleItemRepository;
        this.stockMovementItemRepository = stockMovementItemRepository;
        this.alertRepository = alertRepository;
    }

    @Transactional(readOnly = true)
    public Page<ProductResponseDTO> findAll(Pageable pageable) {
        logger.info("Finding products!");

        return productRepository.findByCompanyId(currentCompany.getId(), pageable)
                .map(this::toResponseDTO);
    }

    @Transactional(readOnly = true)
    public Page<ProductResponseDTO> findActive(Pageable pageable) {
        logger.info("Finding active products!");

        return productRepository.findByCompanyIdAndActiveTrue(currentCompany.getId(), pageable)
                .map(this::toResponseDTO);
    }

    @Transactional(readOnly = true)
    public Page<ProductResponseDTO> findByCategory(Long categoryId, Pageable pageable) {
        logger.info("Finding products by category!");

        findCategoryForRead(categoryId);

        return productRepository.findByCompanyIdAndCategoryIdAndActiveTrue(currentCompany.getId(), categoryId, pageable)
                .map(this::toResponseDTO);
    }

    @Transactional(readOnly = true)
    public Page<ProductResponseDTO> findByBrand(Long brandId, Pageable pageable) {
        logger.info("Finding products by brand!");

        findBrandForRead(brandId);

        return productRepository.findByCompanyIdAndBrandIdAndActiveTrue(currentCompany.getId(), brandId, pageable)
                .map(this::toResponseDTO);
    }

    @Transactional(readOnly = true)
    public Page<ProductResponseDTO> findBySupplier(Long supplierId, Pageable pageable) {
        logger.info("Finding products by supplier!");

        findSupplier(supplierId);

        return productRepository.findByCompanyIdAndSupplierIdAndActiveTrue(currentCompany.getId(), supplierId, pageable)
                .map(this::toResponseDTO);
    }

    @Transactional(readOnly = true)
    public ProductResponseDTO findById(Long id) {
        logger.info("Finding one product!");

        return toResponseDTO(findProduct(id));
    }

    @Transactional(readOnly = true)
    public ProductResponseDTO findByBarcode(String barcode) {
        logger.info("Finding one product by barcode!");

        Product entity = productRepository.findByCompanyIdAndBarcode(currentCompany.getId(), barcode)
                .orElseThrow(() -> new ResourceNotFoundException("No product found for this barcode!"));

        return toResponseDTO(entity);
    }

    @Transactional
    public ProductResponseDTO create(ProductRequestDTO product) {
        logger.info("Creating one product!");

        Long companyId = currentCompany.getId();
        if (product.getBarcode() != null && productRepository.existsByCompanyIdAndBarcode(companyId, product.getBarcode())) {
            throw new DuplicateResourceException("Barcode already registered!");
        }

        Product entity = new Product();
        setProductFields(entity, product);
        entity.setQuantity(product.getQuantity());
        entity.setCompany(companyRepository.getReferenceById(companyId));

        return toResponseDTO(productRepository.save(entity));
    }

    @Transactional
    public ProductResponseDTO update(Long id, ProductRequestDTO product) {
        logger.info("Updating one product!");

        Long companyId = currentCompany.getId();
        productRepository.findByIdAndCompanyId(id, companyId)
                .orElseThrow(() -> new ResourceNotFoundException("No product found for this ID!"));

        if (product.getBarcode() != null &&
                productRepository.existsByCompanyIdAndBarcodeAndIdNot(companyId, product.getBarcode(), id)) {
            throw new DuplicateResourceException("Barcode already registered!");
        }

        Category category = findCategory(product.getCategoryId());
        Brand brand = findBrand(product.getBrandId());
        Supplier supplier = product.getSupplierId() == null ? null : findSupplier(product.getSupplierId());

        companyRepository.lockCompanyForProductCatalogUpdate(companyId)
                .orElseThrow(() -> new ResourceNotFoundException("No company found for product update."));
        productRepository.updateCatalogFields(id, companyId, product.getName(), product.getDescription(),
                product.getBarcode(), product.getPurchasePrice(), product.getSalePrice(), category, brand, supplier);

        return toResponseDTO(findProduct(id));
    }

    @Transactional
    public void toggleActive(Long id) {
        OperationAuthorization.requireOwnerOrAdmin();
        logger.info("Toggling product active status!");

        Product entity = findProduct(id);
        entity.setActive(!entity.getActive());
        productRepository.save(entity);
    }

    @Transactional
    public void delete(Long id) {
        OperationAuthorization.requireOwnerOrAdmin();
        logger.info("Deleting one product!");

        Long companyId = currentCompany.getId();
        Product entity = productRepository.findByIdAndCompanyIdForUpdate(id, companyId)
                .orElseThrow(() -> new ResourceNotFoundException("No product found for this ID!"));

        if (saleItemRepository.existsByProductIdAndCompanyIdNot(id, companyId)
                || stockMovementItemRepository.existsByProductIdAndCompanyIdNot(id, companyId)
                || alertRepository.existsByProductIdAndCompanyIdNot(id, companyId)) {
            throw new ConflictException("PRODUCT_DATA_INTEGRITY_CONFLICT", "Product has references outside the active company and cannot be deleted.");
        }

        if (saleItemRepository.existsByProductIdAndCompanyId(id, companyId)) {
            throw new ConflictException("PRODUCT_HAS_SALES", "Product cannot be deleted because it has sales records; deactivate it instead.");
        }

        if (stockMovementItemRepository.existsByProductIdAndCompanyId(id, companyId)) {
            throw new ConflictException("PRODUCT_HAS_STOCK_MOVEMENTS", "Product cannot be deleted because it has stock movement records; deactivate it instead.");
        }

        if (alertRepository.existsByCompanyIdAndProductId(companyId, id)) {
            throw new ConflictException("PRODUCT_HAS_ALERTS", "Product cannot be deleted because it has alerts; deactivate it instead.");
        }

        productRepository.delete(entity);
    }

    // ─── Métodos internos ─────────────────────────────────────────────────────

    private void setProductFields(Product entity, ProductRequestDTO product) {
        Category category = findCategory(product.getCategoryId());
        Brand brand = findBrand(product.getBrandId());
        Supplier supplier = product.getSupplierId() != null
                ? findSupplier(product.getSupplierId())
                : null;

        entity.setName(product.getName());
        entity.setDescription(product.getDescription());
        entity.setBarcode(product.getBarcode());
        entity.setPurchasePrice(product.getPurchasePrice());
        entity.setSalePrice(product.getSalePrice());
        entity.setCategory(category);
        entity.setBrand(brand);
        entity.setSupplier(supplier);
    }

    private Product findProduct(Long id) {
        return productRepository.findByIdAndCompanyId(id, currentCompany.getId())
                .orElseThrow(() -> new ResourceNotFoundException("No product found for this ID!"));
    }

    private Category findCategory(Long categoryId) {
        Category category = categoryRepository.findByIdAndCompanyIdForUpdate(categoryId, currentCompany.getId())
                .orElseThrow(() -> new ResourceNotFoundException("No category found for this ID!"));
        if (!Boolean.TRUE.equals(category.getActive()))
            throw new ConflictException("Inactive categories cannot be assigned to products.");
        return category;
    }

    private Category findCategoryForRead(Long categoryId) {
        Category category = categoryRepository.findByIdAndCompanyId(categoryId, currentCompany.getId())
                .orElseThrow(() -> new ResourceNotFoundException("No category found for this ID!"));
        if (!Boolean.TRUE.equals(category.getActive())) {
            throw new ConflictException("Inactive categories cannot be assigned to products.");
        }
        return category;
    }

    private Brand findBrand(Long brandId) {
        Brand brand = brandRepository.findByIdAndCompanyIdForUpdate(brandId, currentCompany.getId())
                .orElseThrow(() -> new ResourceNotFoundException("No brand found for this ID!"));
        if (!Boolean.TRUE.equals(brand.getActive())) {
            throw new ConflictException("Inactive brands cannot be assigned to products.");
        }
        return brand;
    }

    private Brand findBrandForRead(Long brandId) {
        Brand brand = brandRepository.findByIdAndCompanyId(brandId, currentCompany.getId())
                .orElseThrow(() -> new ResourceNotFoundException("No brand found for this ID!"));
        if (!Boolean.TRUE.equals(brand.getActive())) {
            throw new ConflictException("Inactive brands cannot be assigned to products.");
        }
        return brand;
    }

    private Supplier findSupplier(Long supplierId) {
        return supplierRepository.findByIdAndCompanyId(supplierId, currentCompany.getId())
                .orElseThrow(() -> new ResourceNotFoundException("No supplier found for this ID!"));
    }

    private ProductResponseDTO toResponseDTO(Product entity) {
        ProductResponseDTO dto = new ProductResponseDTO();

        dto.setId(entity.getId());
        dto.setName(entity.getName());
        dto.setDescription(entity.getDescription());
        dto.setBarcode(entity.getBarcode());
        dto.setPurchasePrice(entity.getPurchasePrice());
        dto.setSalePrice(entity.getSalePrice());
        dto.setQuantity(entity.getQuantity());
        dto.setCreatedAt(entity.getCreatedAt());
        dto.setActive(entity.getActive());

        if (entity.getCategory() != null) {
            dto.setCategoryId(entity.getCategory().getId());
            dto.setCategoryName(entity.getCategory().getName());
        }

        if (entity.getBrand() != null) {
            dto.setBrandId(entity.getBrand().getId());
            dto.setBrandName(entity.getBrand().getName());
        }

        if (entity.getSupplier() != null) {
            dto.setSupplierId(entity.getSupplier().getId());
            dto.setSupplierTradeName(entity.getSupplier().getTradeName());
        }

        return dto;
    }
}
