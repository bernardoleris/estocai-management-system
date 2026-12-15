package br.com.system.services;

import br.com.system.data.dto.request.StockMovementItemRequestDTO;
import br.com.system.data.dto.request.StockMovementRequestDTO;
import br.com.system.data.dto.response.StockMovementItemResponseDTO;
import br.com.system.data.dto.response.StockMovementResponseDTO;
import br.com.system.enums.MovementType;
import br.com.system.exception.BusinessException;
import br.com.system.exception.ConflictException;
import br.com.system.exception.ResourceNotFoundException;
import br.com.system.model.*;
import br.com.system.repository.*;
import br.com.system.security.CurrentCompany;
import br.com.system.security.OperationAuthorization;
import br.com.system.security.TenantPrincipal;
import br.com.system.validation.TextLimits;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.logging.Logger;

@Service
public class StockMovementServices {
    private final Logger logger = Logger.getLogger(StockMovementServices.class.getName());

    private final StockMovementRepository stockMovementRepository;

    private final CompanyRepository companyRepository;

    private final CurrentCompany currentCompany;

    private final ProductRepository productRepository;

    private final AdministratorRepository administratorRepository;

    private final CompanyMembershipRepository membershipRepository;

    private final SupplierRepository supplierRepository;

    private final InventoryService inventoryService;

    public StockMovementServices(StockMovementRepository stockMovementRepository,
                                 CompanyRepository companyRepository, CurrentCompany currentCompany,
                                 ProductRepository productRepository,
                                 AdministratorRepository administratorRepository,
                                 CompanyMembershipRepository membershipRepository,
                                 SupplierRepository supplierRepository, InventoryService inventoryService) {
        this.stockMovementRepository = stockMovementRepository;
        this.companyRepository = companyRepository;
        this.currentCompany = currentCompany;
        this.productRepository = productRepository;
        this.administratorRepository = administratorRepository;
        this.membershipRepository = membershipRepository;
        this.supplierRepository = supplierRepository;
        this.inventoryService = inventoryService;
    }

    @Transactional(readOnly = true)
    public Page<StockMovementResponseDTO> findAll(Pageable pageable) {
        logger.info("Finding stock movements!");

        return toMovementPage(stockMovementRepository.findByCompanyId(currentCompany.getId(), pageable));
    }

    @Transactional(readOnly = true)
    public Page<StockMovementResponseDTO> findByAdmin(Long adminId, Pageable pageable) {
        logger.info("Finding stock movements by administrator!");

        findAdministrator(adminId);

        return toMovementPage(stockMovementRepository.findByCompanyIdAndAdminId(currentCompany.getId(), adminId, pageable));
    }

    @Transactional(readOnly = true)
    public Page<StockMovementResponseDTO> findBySupplier(Long supplierId, Pageable pageable) {
        logger.info("Finding stock movements by supplier!");

        findSupplier(supplierId);

        return toMovementPage(stockMovementRepository.findByCompanyIdAndSupplierId(currentCompany.getId(), supplierId, pageable));
    }

    @Transactional(readOnly = true)
    public Page<StockMovementResponseDTO> findByType(MovementType type, Pageable pageable) {
        logger.info("Finding stock movements by type!");

        return toMovementPage(stockMovementRepository.findByCompanyIdAndType(currentCompany.getId(), type, pageable));
    }

    @Transactional(readOnly = true)
    public StockMovementResponseDTO findById(Long id) {
        logger.info("Finding one stock movement!");

        StockMovementResponseDTO dto = toResponseDTO(findMovement(id));
        if (dto.getType() != MovementType.REVERSAL) {
            Long reversalId = findReversalMovementIds(List.of(dto.getId())).get(dto.getId());
            if (reversalId != null) dto.setReversalMovementId(reversalId);
        }
        return dto;
    }

    @Transactional
    public StockMovementResponseDTO create(StockMovementRequestDTO dto) {
        logger.info("Creating one stock movement!");

        validateMovementRules(dto);

        Administrator admin = findAdminFromToken();
        Supplier supplier = dto.getSupplierId() == null ? null : findSupplier(dto.getSupplierId());

        StockMovement entity = new StockMovement();
        entity.setType(dto.getType());
        entity.setReason(dto.getReason());
        entity.setObservation(dto.getObservation());
        entity.setExitReason(dto.getExitReason());
        entity.setAdmin(admin);
        entity.setSupplier(supplier);
        entity.setCompany(companyRepository.getReferenceById(currentCompany.getId()));

        List<StockMovementItem> items = buildItems(dto.getItems(), entity);
        entity.setItems(items);
        applyInventoryChanges(entity.getType(), items);

        return toResponseDTO(stockMovementRepository.save(entity));
    }

    @Transactional
    public StockMovementResponseDTO reverseMovement(Long id, String reason) {
        OperationAuthorization.requireOwnerOrAdmin();
        StockMovement source = findMovementForUpdate(id);
        return createCompensation(source, reason, false);
    }

    @Transactional
    public StockMovementResponseDTO compensateSaleMovement(Sale sale, String reason) {
        OperationAuthorization.requireOwnerOrAdmin();
        if (sale.getCompany() == null || !currentCompany.getId().equals(sale.getCompany().getId())) {
            throw new ResourceNotFoundException("No sale found in the active company!");
        }
        StockMovement source = stockMovementRepository
                .findBySaleIdAndCompanyId(sale.getId(), currentCompany.getId())
                .orElseThrow(() -> new ConflictException("SALE_STOCK_MOVEMENT_MISSING",
                        "Completed sale has no stock movement; stock was not changed."));
        return createCompensation(source, reason, true);
    }

    public boolean hasSaleMovement(Sale sale) {
        return sale.getCompany() != null
                && currentCompany.getId().equals(sale.getCompany().getId())
                && stockMovementRepository.existsBySaleIdAndCompanyId(sale.getId(), currentCompany.getId());
    }

    @Transactional
    public void createFromSale(Sale sale) {
        logger.info("Creating stock movement from sale!");

        StockMovement entity = buildSaleMovement(sale);
        applyInventoryChanges(entity.getType(), entity.getItems());

        stockMovementRepository.save(entity);
    }

    @Transactional
    public void applyOrCreateFromSale(Sale sale) {
        stockMovementRepository.findBySaleIdAndCompanyId(sale.getId(), sale.getCompany().getId())
                .ifPresentOrElse(movement -> {
                    movement.getItems().clear();
                    movement.getItems().addAll(buildSaleItems(sale, movement));
                    applyInventoryChanges(movement.getType(), movement.getItems());
                    stockMovementRepository.save(movement);
                }, () -> createFromSale(sale));
    }

    private StockMovement buildSaleMovement(Sale sale) {
        StockMovement entity = new StockMovement();
        entity.setType(MovementType.SALE);
        entity.setSale(sale);
        entity.setAdmin(sale.getAdmin());
        entity.setCompany(sale.getCompany());
        entity.setItems(buildSaleItems(sale, entity));

        return entity;
    }

    private List<StockMovementItem> buildSaleItems(Sale sale, StockMovement movement) {
        List<StockMovementItem> items = new ArrayList<>();
        for (SaleItem saleItem : sale.getItems()) {
            StockMovementItem item = new StockMovementItem();
            item.setStockMovement(movement);
            item.setProduct(saleItem.getProduct());
            item.setQuantity(saleItem.getQuantity());
            items.add(item);
        }

        return items;
    }

    // ─── Métodos internos ─────────────────────────────────────────────────────

    private void validateMovementRules(StockMovementRequestDTO dto) {
        if (dto.getItems() == null || dto.getItems().isEmpty()) {
            throw new BusinessException("At least one item is required!");
        }

        if (dto.getReason() != null && dto.getReason().length() > TextLimits.STOCK_MOVEMENT_REASON) {
            throw new BusinessException("Reason must have at most " + TextLimits.STOCK_MOVEMENT_REASON + " characters!");
        }
        if (dto.getObservation() != null
                && dto.getObservation().length() > TextLimits.STOCK_MOVEMENT_OBSERVATION) {
            throw new BusinessException("Observation must have at most "
                    + TextLimits.STOCK_MOVEMENT_OBSERVATION + " characters!");
        }

        if (dto.getType() == MovementType.ADJUSTMENT &&
                (dto.getReason() == null || dto.getReason().isBlank())) {
            throw new BusinessException("Reason is required for adjustments!");
        }

        if (dto.getType() == MovementType.EXIT && dto.getExitReason() == null) {
            throw new BusinessException("Exit reason is required for exits!");
        }

        if (dto.getType() == MovementType.SALE) {
            throw new BusinessException("Sale movements are generated automatically!");
        }
        if (dto.getType() == MovementType.REVERSAL) {
            throw new BusinessException("Reversal movements are generated from an existing movement!");
        }
    }

    private List<StockMovementItem> buildItems(
            List<StockMovementItemRequestDTO> itemDTOs,
            StockMovement movement) {

        List<StockMovementItem> items = new ArrayList<>();

        for (StockMovementItemRequestDTO itemDTO : itemDTOs) {
            Product product = findProduct(itemDTO.getProductId());
            int quantity = itemDTO.getQuantity();

            StockMovementItem item = new StockMovementItem();
            item.setStockMovement(movement);
            item.setProduct(product);
            item.setQuantity(quantity);
            items.add(item);
        }

        return items;
    }

    private void applyInventoryChanges(MovementType type, List<StockMovementItem> items) {
        items.stream()
                .sorted(Comparator.comparing(item -> item.getProduct().getId()))
                .forEach(item -> {
                    Product product = item.getProduct();
                    int quantity = item.getQuantity();
                    switch (type) {
                        case ENTRY -> inventoryService.increase(product, quantity);
                        case EXIT, SALE -> inventoryService.decrease(product, quantity);
                        case ADJUSTMENT -> applyAdjustment(item, product, quantity);
                        case REVERSAL -> throw new IllegalStateException(
                                "Reversal inventory changes must use the compensation flow.");
                    }
                });
    }

    private void applyAdjustment(StockMovementItem item, Product product, int quantityReal) {
        int quantityBefore = inventoryService.setQuantity(product, quantityReal);
        int difference = quantityReal - quantityBefore;

        item.setQuantityBefore(quantityBefore);
        item.setQuantityDifference(difference);

    }

    private StockMovementResponseDTO createCompensation(StockMovement source, String reason, boolean allowSale) {
        String normalizedReason = reason == null ? "" : reason.trim();
        if (normalizedReason.isEmpty() || normalizedReason.length() > TextLimits.STOCK_MOVEMENT_REASON) {
            throw new BusinessException("A reversal reason between 1 and "
                    + TextLimits.STOCK_MOVEMENT_REASON + " characters is required!");
        }
        if (source.getType() == MovementType.REVERSAL ||
                (source.getType() == MovementType.SALE && !allowSale)) {
            throw new ConflictException("MOVEMENT_NOT_REVERSIBLE",
                    "This movement can only be reversed through its originating operation.");
        }
        if (source.getCompany() == null || !currentCompany.getId().equals(source.getCompany().getId())) {
            throw new ResourceNotFoundException("No stock movement found in the active company!");
        }
        if (stockMovementRepository.existsByReversesMovementIdAndCompanyId(source.getId(), currentCompany.getId())) {
            throw new ConflictException("MOVEMENT_ALREADY_REVERSED", "This movement already has a reversal.");
        }

        Map<Long, ReversalLine> reversalLines = calculateInverseLines(source);
        StockMovement compensation = new StockMovement();
        compensation.setType(MovementType.REVERSAL);
        compensation.setDate(LocalDateTime.now());
        compensation.setCompany(source.getCompany());
        compensation.setAdmin(findAdminFromToken());
        compensation.setReason(normalizedReason);
        compensation.setObservation("Reversal of stock movement #" + source.getId());
        compensation.setReversesMovement(source);

        List<StockMovementItem> items = new ArrayList<>();
        for (ReversalLine line : reversalLines.values()) {
            int quantityBefore = inventoryService.applyDelta(line.product(), line.delta());
            StockMovementItem item = new StockMovementItem();
            item.setStockMovement(compensation);
            item.setProduct(line.product());
            item.setQuantity(Math.abs(line.delta()));
            item.setQuantityBefore(quantityBefore);
            item.setQuantityDifference(line.delta());
            items.add(item);
        }
        compensation.setItems(items);

        return toResponseDTO(stockMovementRepository.saveAndFlush(compensation));
    }

    private Map<Long, ReversalLine> calculateInverseLines(StockMovement source) {
        if (source.getCompany() == null) {
            throw new ConflictException("MOVEMENT_COMPANY_MISSING",
                    "The movement has no company and cannot be reversed safely.");
        }
        Map<Long, ReversalLine> lines = new TreeMap<>();
        for (StockMovementItem item : source.getItems()) {
            Product product = item.getProduct();
            if (product == null || product.getCompany() == null ||
                    !source.getCompany().getId().equals(product.getCompany().getId())) {
                throw new ConflictException("MOVEMENT_PRODUCT_SCOPE_CONFLICT",
                        "The movement contains a product outside its company and cannot be reversed.");
            }

            int inverseDelta;
            try {
                inverseDelta = Math.negateExact(appliedDelta(source, item));
                ReversalLine current = lines.get(product.getId());
                int combinedDelta = current == null ? inverseDelta : Math.addExact(current.delta(), inverseDelta);
                lines.put(product.getId(), new ReversalLine(product, combinedDelta));
            } catch (ArithmeticException exception) {
                throw new ConflictException("MOVEMENT_QUANTITY_OUT_OF_RANGE",
                        "Movement quantities exceed the supported range and cannot be reversed.");
            }
        }
        if (lines.isEmpty()) {
            throw new ConflictException("MOVEMENT_HAS_NO_ITEMS", "A movement without items cannot be reversed.");
        }
        return lines;
    }

    private int appliedDelta(StockMovement movement, StockMovementItem item) {
        return switch (movement.getType()) {
            case ENTRY -> item.getQuantity();
            case EXIT, SALE -> -item.getQuantity();
            case ADJUSTMENT -> {
                if (item.getQuantityDifference() != null) yield item.getQuantityDifference();
                if (item.getQuantity() != null && item.getQuantityBefore() != null) {
                    yield item.getQuantity() - item.getQuantityBefore();
                }
                throw new ConflictException("MOVEMENT_ADJUSTMENT_DATA_MISSING",
                        "The adjustment has no recorded stock difference and cannot be reversed safely.");
            }
            case REVERSAL -> {
                if (item.getQuantityDifference() == null) {
                    throw new ConflictException("MOVEMENT_REVERSAL_DATA_MISSING",
                            "The reversal has no recorded stock difference.");
                }
                yield item.getQuantityDifference();
            }
        };
    }

    private Administrator findAdminFromToken() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication != null && authentication.getPrincipal() instanceof TenantPrincipal principal) {
            if (!currentCompany.getId().equals(principal.getCompanyId()) ||
                    !membershipRepository.existsByCompanyIdAndUserIdAndActiveTrue(
                            currentCompany.getId(), principal.getUserId())) {
                throw new ResourceNotFoundException("Administrator not found in the active company!");
            }
            return administratorRepository.findByUserId(principal.getUserId())
                    .orElseThrow(() -> new ResourceNotFoundException("Administrator not found!"));
        }

        return administratorRepository.findByLogin(authentication.getName())
                .orElseThrow(() -> new ResourceNotFoundException("Administrator not found!"));
    }

    private StockMovement findMovement(Long id) {
        return stockMovementRepository.findByIdAndCompanyId(id, currentCompany.getId())
                .orElseThrow(() -> new ResourceNotFoundException("No stock movement found for this ID!"));
    }

    private StockMovement findMovementForUpdate(Long id) {
        return stockMovementRepository.findByIdAndCompanyIdForUpdate(id, currentCompany.getId())
                .orElseThrow(() -> new ResourceNotFoundException("No stock movement found for this ID!"));
    }

    private Page<StockMovementResponseDTO> toMovementPage(Page<StockMovement> movements) {
        Page<StockMovementResponseDTO> response = movements.map(this::toResponseDTO);
        List<Long> sourceIds = response.getContent().stream()
                .filter(movement -> movement.getType() != MovementType.REVERSAL)
                .map(StockMovementResponseDTO::getId)
                .toList();
        if (sourceIds.isEmpty()) return response;

        Map<Long, Long> reversalIdsBySource = findReversalMovementIds(sourceIds);
        response.getContent().forEach(movement -> {
            Long reversalId = reversalIdsBySource.get(movement.getId());
            if (reversalId != null) movement.setReversalMovementId(reversalId);
        });
        return response;
    }

    private Map<Long, Long> findReversalMovementIds(List<Long> sourceIds) {
        Map<Long, Long> reversalIdsBySource = new HashMap<>();
        stockMovementRepository.findReversalReferences(sourceIds, currentCompany.getId())
                .forEach(reference -> reversalIdsBySource.put(reference.getSourceId(), reference.getReversalId()));
        return reversalIdsBySource;
    }

    private Product findProduct(Long productId) {
        return productRepository.findByIdAndCompanyId(productId, currentCompany.getId())
                .orElseThrow(() -> new ResourceNotFoundException("No product found for this ID!"));
    }

    private Administrator findAdministrator(Long adminId) {
        Administrator administrator = administratorRepository.findById(adminId)
                .orElseThrow(() -> new ResourceNotFoundException("No administrator found for this ID!"));
        if (!membershipRepository.existsByCompanyIdAndUserIdAndActiveTrue(
                currentCompany.getId(), administrator.getUser().getId())) {
            throw new ResourceNotFoundException("No administrator found for this ID!");
        }
        return administrator;
    }

    private Supplier findSupplier(Long supplierId) {
        return supplierRepository.findByIdAndCompanyId(supplierId, currentCompany.getId())
                .orElseThrow(() -> new ResourceNotFoundException("No supplier found for this ID!"));
    }

    // ─── Mapeamento para DTO ──────────────────────────────────────────────────

    private StockMovementResponseDTO toResponseDTO(StockMovement entity) {
        StockMovementResponseDTO dto = new StockMovementResponseDTO();

        dto.setId(entity.getId());
        dto.setType(entity.getType());
        dto.setTypeLabel(entity.getType().getLabel());
        dto.setReason(entity.getReason());
        dto.setObservation(entity.getObservation());
        dto.setDate(entity.getDate());

        if (entity.getExitReason() != null) {
            dto.setExitReason(entity.getExitReason());
            dto.setExitReasonLabel(entity.getExitReason().getLabel());
        }

        if (entity.getAdmin() != null) {
            dto.setAdminId(entity.getAdmin().getId());
            dto.setAdminLogin(entity.getAdmin().getLogin());
            dto.setAdminName(entity.getAdmin().getUser().getFirstName() + " " + entity.getAdmin().getUser().getLastName());
        }

        if (entity.getSupplier() != null) {
            dto.setSupplierId(entity.getSupplier().getId());
            dto.setSupplierTradeName(entity.getSupplier().getTradeName());
        }

        if (entity.getSale() != null) {
            dto.setSaleId(entity.getSale().getId());
            dto.setSaleNumber(entity.getSale().getSaleNumber());
        }
        if (entity.getReversesMovement() != null) {
            dto.setReversesMovementId(entity.getReversesMovement().getId());
        }

        dto.setItems(entity.getItems().stream()
                .map(this::toItemResponseDTO)
                .toList());

        return dto;
    }

    private StockMovementItemResponseDTO toItemResponseDTO(StockMovementItem item) {
        StockMovementItemResponseDTO dto = new StockMovementItemResponseDTO();

        dto.setId(item.getId());
        dto.setQuantity(item.getQuantity());
        dto.setQuantityBefore(item.getQuantityBefore());
        dto.setQuantityDifference(item.getQuantityDifference());

        if (item.getProduct() != null) {
            dto.setProductId(item.getProduct().getId());
            dto.setProductName(item.getProduct().getName());
        }

        return dto;
    }

    private record ReversalLine(Product product, int delta) {}
}
