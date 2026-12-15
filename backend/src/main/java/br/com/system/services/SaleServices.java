package br.com.system.services;

import br.com.system.data.dto.request.SaleItemRequestDTO;
import br.com.system.data.dto.request.SaleCancellationRequestDTO;
import br.com.system.data.dto.request.SaleRequestDTO;
import br.com.system.data.dto.response.SaleItemResponseDTO;
import br.com.system.data.dto.response.SaleResponseDTO;
import br.com.system.enums.Payment;
import br.com.system.enums.SaleStatus;
import br.com.system.exception.BusinessException;
import br.com.system.exception.ConflictException;
import br.com.system.exception.ResourceNotFoundException;
import br.com.system.model.Administrator;
import br.com.system.model.Client;
import br.com.system.model.Company;
import br.com.system.model.Product;
import br.com.system.model.Sale;
import br.com.system.model.SaleItem;
import br.com.system.repository.AdministratorRepository;
import br.com.system.repository.ClientRepository;
import br.com.system.repository.ProductRepository;
import br.com.system.repository.SaleRepository;
import br.com.system.repository.CompanyRepository;
import br.com.system.repository.CompanyMembershipRepository;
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

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.logging.Logger;

@Service
@Transactional
public class SaleServices {
    private final Logger logger = Logger.getLogger(SaleServices.class.getName());

    private final SaleRepository saleRepository;

    private final CompanyRepository companyRepository;

    private final CurrentCompany currentCompany;

    private final AdministratorRepository administratorRepository;

    private final CompanyMembershipRepository membershipRepository;

    private final ClientRepository clientRepository;

    private final ProductRepository productRepository;

    private final StockMovementServices stockMovementServices;

    public SaleServices(SaleRepository saleRepository, CompanyRepository companyRepository,
                        CurrentCompany currentCompany, AdministratorRepository administratorRepository,
                        CompanyMembershipRepository membershipRepository, ClientRepository clientRepository,
                        ProductRepository productRepository, StockMovementServices stockMovementServices) {
        this.saleRepository = saleRepository;
        this.companyRepository = companyRepository;
        this.currentCompany = currentCompany;
        this.administratorRepository = administratorRepository;
        this.membershipRepository = membershipRepository;
        this.clientRepository = clientRepository;
        this.productRepository = productRepository;
        this.stockMovementServices = stockMovementServices;
    }

    @Transactional(readOnly = true)
    public Page<SaleResponseDTO> findAll(Pageable pageable) {
        logger.info("Finding sales!");

        return saleRepository.findByCompanyIdAndStatusIn(
                        currentCompany.getId(), List.of(SaleStatus.COMPLETED, SaleStatus.CANCELED), pageable)
                .map(this::toResponseDTO);
    }

    @Transactional(readOnly = true)
    public Page<SaleResponseDTO> findByStatus(SaleStatus status, Pageable pageable) {
        logger.info("Finding sales by status!");

        return saleRepository.findByCompanyIdAndStatus(currentCompany.getId(), status, pageable)
                .map(this::toResponseDTO);
    }

    @Transactional(readOnly = true)
    public Page<SaleResponseDTO> findByAdmin(Long adminId, Pageable pageable) {
        logger.info("Finding sales by administrator!");

        findAdministrator(adminId);

        return saleRepository.findByCompanyIdAndAdminIdAndStatusIn(
                        currentCompany.getId(), adminId, List.of(SaleStatus.COMPLETED, SaleStatus.CANCELED), pageable)
                .map(this::toResponseDTO);
    }

    @Transactional(readOnly = true)
    public Page<SaleResponseDTO> findByClient(Long clientId, Pageable pageable) {
        logger.info("Finding sales by client!");

        findClient(clientId);

        return saleRepository.findByCompanyIdAndClientIdAndStatusIn(
                        currentCompany.getId(), clientId, List.of(SaleStatus.COMPLETED, SaleStatus.CANCELED), pageable)
                .map(this::toResponseDTO);
    }

    @Transactional(readOnly = true)
    public SaleResponseDTO findById(Long id) {
        logger.info("Finding one sale!");

        return toResponseDTO(findSale(id));
    }

    public SaleResponseDTO create(SaleRequestDTO sale) {
        logger.info("Creating one sale!");
        validateRequestedStatus(sale);

        Sale entity = new Sale();
        entity.setCompany(companyRepository.getReferenceById(currentCompany.getId()));
        PreparedSale preparedSale = prepareSale(entity, sale);
        assignSaleNumberWhenCompleted(entity, preparedSale.status());
        applyPreparedSale(entity, preparedSale);
        Sale savedSale = saleRepository.save(entity);
        createStockMovementIfCompleted(savedSale);

        return toResponseDTO(savedSale);
    }

    public SaleResponseDTO update(Long id, SaleRequestDTO sale) {
        logger.info("Updating one sale!");

        Sale entity = findSaleForUpdate(id);
        if (entity.getStatus() != SaleStatus.PENDING) {
            throw new ConflictException("SALE_NOT_EDITABLE", "Only pending sales can be edited.");
        }
        OperationAuthorization.requireOwnerAdminOrOwnDraft(entity.getAdmin().getUser().getId());
        validateRequestedStatus(sale);
        PreparedSale preparedSale = prepareSale(entity, sale);
        assignSaleNumberWhenCompleted(entity, preparedSale.status());
        applyPreparedSale(entity, preparedSale);
        Sale savedSale = saleRepository.save(entity);
        createStockMovementIfCompleted(savedSale);

        return toResponseDTO(savedSale);
    }

    public SaleResponseDTO cancel(Long id, SaleCancellationRequestDTO request) {
        logger.info("Canceling one sale!");

        Sale entity = findSaleForUpdate(id);
        OperationAuthorization.requireOwnerOrAdmin();
        if (entity.getStatus() == SaleStatus.CANCELED) {
            throw new ConflictException("SALE_ALREADY_CANCELED", "This sale has already been canceled.");
        }
        if (entity.getStatus() != SaleStatus.COMPLETED) {
            throw new ConflictException("SALE_NOT_COMPLETED", "Only completed sales can be canceled.");
        }

        String reason = request == null || request.getReason() == null ? "" : request.getReason().trim();
        if (reason.isEmpty() || reason.length() > TextLimits.SALE_CANCELLATION_REASON) {
            throw new BusinessException("A cancellation reason between 1 and "
                    + TextLimits.SALE_CANCELLATION_REASON + " characters is required!");
        }

        stockMovementServices.compensateSaleMovement(entity, reason);

        entity.setStatus(SaleStatus.CANCELED);
        entity.setCanceledAt(LocalDateTime.now());
        entity.setCanceledBy(findAdminFromToken());
        entity.setCancellationReason(reason);

        return toResponseDTO(saleRepository.save(entity));
    }

    public void delete(Long id) {
        Sale entity = findSaleForUpdate(id);
        OperationAuthorization.requireOwnerAdminOrOwnDraft(entity.getAdmin().getUser().getId());
        if (entity.getStatus() != SaleStatus.PENDING) {
            throw new ConflictException("SALE_NOT_DISCARDABLE", "Only draft sales can be discarded.");
        }
        if (stockMovementServices.hasSaleMovement(entity)) {
            throw new ConflictException("DRAFT_HAS_STOCK_MOVEMENT",
                    "A draft with a stock movement cannot be discarded.");
        }
        logger.info("Discarding draft sale!");
        saleRepository.delete(entity);
    }

    // ─── Métodos internos ─────────────────────────────────────────────────────

    private PreparedSale prepareSale(Sale entity, SaleRequestDTO sale) {
        Administrator admin = findAdminFromToken();
        Client client = sale.getClientId() != null ? findActiveClient(sale.getClientId()) : null;
        List<SaleItem> items = sale.getItems() == null ? List.of() : sale.getItems().stream()
                .map(itemDTO -> buildSaleItem(entity, itemDTO))
                .toList();
        BigDecimal discount = valueOrZero(sale.getDiscount());
        BigDecimal itemsTotal = items.stream()
                .map(SaleItem::getSubtotal)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        if (discount.compareTo(itemsTotal) > 0) {
            throw new BusinessException("Sale discount cannot exceed its items total!");
        }

        return new PreparedSale(admin, client,
                sale.getStatus() == null ? SaleStatus.PENDING : sale.getStatus(),
                sale.getPaymentMethod(), discount, sale.getNotes(), items, itemsTotal.subtract(discount));
    }

    private void applyPreparedSale(Sale entity, PreparedSale preparedSale) {
        entity.setAdmin(preparedSale.admin());
        entity.setClient(preparedSale.client());
        entity.setStatus(preparedSale.status());
        entity.setPaymentMethod(preparedSale.paymentMethod());
        entity.setDiscount(preparedSale.discount());
        entity.setNotes(preparedSale.notes());
        entity.getItems().clear();
        entity.getItems().addAll(preparedSale.items());
        entity.setTotalValue(preparedSale.totalValue());
    }

    private SaleItem buildSaleItem(Sale sale, SaleItemRequestDTO itemDTO) {
        Product product = findProduct(itemDTO.getProductId());
        BigDecimal unitPrice = itemDTO.getUnitPrice() == null ? product.getSalePrice() : itemDTO.getUnitPrice();
        BigDecimal discount = valueOrZero(itemDTO.getDiscount());
        Integer quantity = itemDTO.getQuantity() == null ? 0 : itemDTO.getQuantity();

        BigDecimal grossValue = unitPrice.multiply(BigDecimal.valueOf(quantity));
        if (discount.compareTo(grossValue) > 0) {
            throw new br.com.system.exception.BusinessException(
                    "Item discount cannot exceed its gross value!"
            );
        }

        SaleItem item = new SaleItem();
        item.setSale(sale);
        item.setProduct(product);
        item.setQuantity(quantity);
        item.setUnitPrice(unitPrice);
        item.setDiscount(discount);
        item.setSubtotal(calculateSubtotal(quantity, unitPrice, discount));

        return item;
    }

    private void createStockMovementIfCompleted(Sale sale) {
        if (sale.getStatus() == SaleStatus.COMPLETED) {
            stockMovementServices.applyOrCreateFromSale(sale);
        }
    }

    private void assignSaleNumberWhenCompleted(Sale sale, SaleStatus requestedStatus) {
        if (requestedStatus != SaleStatus.COMPLETED || sale.getSaleNumber() != null) {
            return;
        }

        Long lastSaleNumber = companyRepository.findLastSaleNumberByIdForUpdate(currentCompany.getId())
                .orElseThrow(() -> new ResourceNotFoundException("No company found for sale numbering."));
        Company company = companyRepository.getReferenceById(currentCompany.getId());
        long nextSaleNumber = lastSaleNumber + 1;
        company.setLastSaleNumber(nextSaleNumber);
        sale.setSaleNumber(nextSaleNumber);
    }

    private void validateRequestedStatus(SaleRequestDTO request) {
        if (request.getStatus() == SaleStatus.CANCELED) {
            throw new BusinessException("Use the sale cancellation operation to cancel a sale!");
        }
    }

    private BigDecimal calculateSubtotal(Integer quantity, BigDecimal unitPrice, BigDecimal discount) {
        return unitPrice.multiply(BigDecimal.valueOf(quantity)).subtract(discount);
    }

    private BigDecimal valueOrZero(BigDecimal value) {
        return value == null ? BigDecimal.ZERO : value;
    }

    private record PreparedSale(Administrator admin, Client client, SaleStatus status, Payment paymentMethod,
                                BigDecimal discount, String notes, List<SaleItem> items, BigDecimal totalValue) {}

    private Administrator findAdminFromToken() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication != null && authentication.getPrincipal() instanceof TenantPrincipal principal) {
            if (!currentCompany.getId().equals(principal.getCompanyId())
                    || !membershipRepository.existsByCompanyIdAndUserIdAndActiveTrue(
                    currentCompany.getId(), principal.getUserId())) {
                throw new ResourceNotFoundException("Administrator not found in the active company!");
            }
            return administratorRepository.findByUserId(principal.getUserId())
                    .orElseThrow(() -> new ResourceNotFoundException("Administrator not found!"));
        }

        return administratorRepository.findByLogin(authentication.getName())
                .orElseThrow(() -> new ResourceNotFoundException("Administrator not found!"));
    }

    private Sale findSale(Long id) {
        return saleRepository.findByIdAndCompanyId(id, currentCompany.getId())
                .orElseThrow(() -> new ResourceNotFoundException("No sale found for this ID!"));
    }

    private Sale findSaleForUpdate(Long id) {
        return saleRepository.findByIdAndCompanyIdForUpdate(id, currentCompany.getId())
                .orElseThrow(() -> new ResourceNotFoundException("No sale found for this ID!"));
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

    private Client findClient(Long clientId) {
        return clientRepository.findByIdAndCompanyId(clientId, currentCompany.getId())
                .orElseThrow(() -> new ResourceNotFoundException("No client found for this ID!"));
    }

    private Client findActiveClient(Long clientId) {
        Client client = findClient(clientId);
        if (!Boolean.TRUE.equals(client.getActive())) {
            throw new BusinessException("Inactive clients cannot be associated with a sale!");
        }
        return client;
    }

    private Product findProduct(Long productId) {
        return productRepository.findByIdAndCompanyId(productId, currentCompany.getId())
                .orElseThrow(() -> new ResourceNotFoundException("No product found for this ID!"));
    }

    private SaleResponseDTO toResponseDTO(Sale entity) {
        SaleResponseDTO dto = new SaleResponseDTO();

        dto.setId(entity.getId());
        dto.setSaleNumber(entity.getSaleNumber());
        dto.setDate(entity.getDate());
        dto.setStatus(entity.getStatus());
        dto.setCanceledAt(entity.getCanceledAt());
        dto.setCancellationReason(entity.getCancellationReason());

        if (entity.getCanceledBy() != null) {
            dto.setCanceledById(entity.getCanceledBy().getId());
            dto.setCanceledByLogin(entity.getCanceledBy().getLogin());
            if (entity.getCanceledBy().getUser() != null) {
                dto.setCanceledByName(entity.getCanceledBy().getUser().getFirstName() + " "
                        + entity.getCanceledBy().getUser().getLastName());
            }
        }
        dto.setPaymentMethod(entity.getPaymentMethod());
        dto.setDiscount(entity.getDiscount());
        dto.setTotalValue(entity.getTotalValue());
        dto.setNotes(entity.getNotes());

        if (entity.getAdmin() != null) {
            dto.setAdminId(entity.getAdmin().getId());
            dto.setAdminLogin(entity.getAdmin().getLogin());
            dto.setAdminName(entity.getAdmin().getUser().getFirstName() + " " + entity.getAdmin().getUser().getLastName());
        }

        if (entity.getClient() != null) {
            dto.setClientId(entity.getClient().getId());
            dto.setClientDocumentNumber(entity.getClient().getDocumentNumber());
            dto.setClientDocumentType(entity.getClient().getDocumentType());
            dto.setClientName(entity.getClient().getFirstName() + " " + entity.getClient().getLastName());
        }

        List<SaleItemResponseDTO> items = new ArrayList<>();
        for (SaleItem item : entity.getItems()) {
            items.add(toItemResponseDTO(item));
        }
        dto.setItems(items);

        return dto;
    }

    private SaleItemResponseDTO toItemResponseDTO(SaleItem entity) {
        SaleItemResponseDTO dto = new SaleItemResponseDTO();

        dto.setId(entity.getId());
        dto.setQuantity(entity.getQuantity());
        dto.setUnitPrice(entity.getUnitPrice());
        dto.setSubtotal(entity.getSubtotal());
        dto.setDiscount(entity.getDiscount());

        if (entity.getSale() != null) {
            dto.setSaleId(entity.getSale().getId());
        }

        if (entity.getProduct() != null) {
            dto.setProductId(entity.getProduct().getId());
            dto.setProductName(entity.getProduct().getName());
        }

        return dto;
    }
}
