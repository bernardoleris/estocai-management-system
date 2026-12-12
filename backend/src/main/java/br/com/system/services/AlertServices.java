package br.com.system.services;

import br.com.system.data.dto.request.AlertRequestDTO;
import br.com.system.data.dto.response.AlertAssigneeResponseDTO;
import br.com.system.data.dto.response.AlertResponseDTO;
import br.com.system.enums.CompanyRole;
import br.com.system.exception.ResourceNotFoundException;
import br.com.system.exception.ConflictException;
import org.springframework.security.access.AccessDeniedException;
import br.com.system.model.Administrator;
import br.com.system.model.Alert;
import br.com.system.model.Product;
import br.com.system.repository.AdministratorRepository;
import br.com.system.repository.AlertRepository;
import br.com.system.repository.CompanyRepository;
import br.com.system.repository.CompanyMembershipRepository;
import br.com.system.repository.ProductRepository;
import br.com.system.security.CurrentCompany;
import br.com.system.security.OperationAuthorization;
import br.com.system.security.TenantPrincipal;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Objects;
import java.util.logging.Logger;

@Service
@Transactional(readOnly = true)
public class AlertServices {
    private final Logger logger = Logger.getLogger(AlertServices.class.getName());

    private final AlertRepository alertRepository;

    private final ProductRepository productRepository;

    private final AdministratorRepository administratorRepository;

    private final CompanyRepository companyRepository;

    private final CompanyMembershipRepository membershipRepository;

    private final CurrentCompany currentCompany;

    private final StockNotificationService stockNotificationService;

    public AlertServices(AlertRepository alertRepository, ProductRepository productRepository,
                         AdministratorRepository administratorRepository, CompanyRepository companyRepository,
                         CompanyMembershipRepository membershipRepository, CurrentCompany currentCompany,
                         StockNotificationService stockNotificationService) {
        this.alertRepository = alertRepository;
        this.productRepository = productRepository;
        this.administratorRepository = administratorRepository;
        this.companyRepository = companyRepository;
        this.membershipRepository = membershipRepository;
        this.currentCompany = currentCompany;
        this.stockNotificationService = stockNotificationService;
    }

    public List<AlertResponseDTO> findAll() {
        logger.info("Finding alerts!");

        return alertRepository.findByCompanyId(currentCompany.getId()).stream()
                .map(this::toResponseDTO)
                .toList();
    }

    public List<AlertResponseDTO> findActive() {
        logger.info("Finding active alerts!");

        return alertRepository.findByCompanyIdAndActiveTrue(currentCompany.getId()).stream()
                .map(this::toResponseDTO)
                .toList();
    }

    public List<AlertAssigneeResponseDTO> findAssignees() {
        return membershipRepository.findByCompanyIdOrderByIdAsc(currentCompany.getId()).stream()
                .filter(membership -> Boolean.TRUE.equals(membership.getActive()))
                .filter(membership -> membership.getRole() == CompanyRole.COMPANY_OWNER || membership.getRole() == CompanyRole.ADMIN)
                .map(membership -> administratorRepository.findByUserId(membership.getUser().getId()).orElse(null))
                .filter(java.util.Objects::nonNull)
                .map(administrator -> {
                    AlertAssigneeResponseDTO dto = new AlertAssigneeResponseDTO();
                    dto.setId(administrator.getId());
                    dto.setLogin(administrator.getLogin());
                    dto.setName(administrator.getUser().getFirstName() + " " + administrator.getUser().getLastName());
                    return dto;
                })
                .toList();
    }

    public List<AlertResponseDTO> findByAdmin(Long adminId) {
        logger.info("Finding alerts by administrator!");

        findAdministrator(adminId);

        return alertRepository.findByCompanyIdAndCreatedByIdAndActiveTrue(currentCompany.getId(), adminId).stream()
                .map(this::toResponseDTO)
                .toList();
    }

    public List<AlertResponseDTO> findByProduct(Long productId) {
        logger.info("Finding alerts by product!");

        findProduct(productId);

        return alertRepository.findByCompanyIdAndProductIdAndActiveTrue(currentCompany.getId(), productId).stream()
                .map(this::toResponseDTO)
                .toList();
    }

    public AlertResponseDTO findById(Long id) {
        logger.info("Finding one alert!");

        return toResponseDTO(findAlert(id));
    }

    @Transactional
    public AlertResponseDTO create(AlertRequestDTO dto) {
        OperationAuthorization.requireOwnerOrAdmin();
        logger.info("Creating one alert!");

        Product product = stockNotificationService.lockProductForRule(findProduct(dto.getProductId()));
        Alert entity = new Alert();
        entity.setCreatedBy(findAdminFromToken());
        setAlertFields(entity, dto, product);
        entity.setCompany(companyRepository.getReferenceById(currentCompany.getId()));
        Alert saved = alertRepository.save(entity);
        stockNotificationService.notifyIfCurrentlyTriggered(saved);
        return toResponseDTO(saved);
    }

    @Transactional
    public AlertResponseDTO update(Long id, AlertRequestDTO dto) {
        OperationAuthorization.requireOwnerOrAdmin();
        logger.info("Updating one alert!");

        Product product = stockNotificationService.lockProductForRule(findProduct(dto.getProductId()));
        Alert entity = findAlertForUpdate(id);
        setAlertFields(entity, dto, product);
        Alert saved = alertRepository.save(entity);
        stockNotificationService.notifyIfCurrentlyTriggered(saved);
        return toResponseDTO(saved);
    }

    @Transactional
    public AlertResponseDTO activate(Long id) {
        OperationAuthorization.requireOwnerOrAdmin();
        logger.info("Activating one alert!");

        Long companyId = currentCompany.getId();
        Long productId = alertRepository.findProductIdByIdAndCompanyId(id, companyId)
                .orElseThrow(() -> new ResourceNotFoundException("No alert found for this ID!"));
        Product product = stockNotificationService.lockProductForRule(productId);
        Alert entity = findAlertForUpdate(id);

        if (!Objects.equals(entity.getProduct().getId(), productId)) {
            throw new ConflictException(
                    "ALERT_CHANGED_CONCURRENTLY",
                    "Alert product changed while it was being activated; reload and try again.");
        }

        if (!Boolean.TRUE.equals(entity.getActive())) {
            entity.setProduct(product);
            entity.setActive(true);
            Alert saved = alertRepository.save(entity);
            stockNotificationService.notifyIfCurrentlyTriggered(saved);
            return toResponseDTO(saved);
        }

        return toResponseDTO(entity);
    }

    @Transactional
    public void deactivate(Long id) {
        logger.info("Deactivating one alert!");

        Alert entity = findAlertForUpdate(id);
        if (!canManageAssignments()) {
            Long creatorUserId = entity.getCreatedBy() == null
                    ? null
                    : entity.getCreatedBy().getUser().getId();
            OperationAuthorization.requireOperatorOwns(creatorUserId);
        }
        entity.setActive(false);
        alertRepository.save(entity);
    }

    @Transactional
    public void delete(Long id) {
        OperationAuthorization.requireOwnerOrAdmin();
        logger.info("Permanently deleting one alert!");

        Long companyId = currentCompany.getId();
        Long productId = alertRepository.findProductIdByIdAndCompanyId(id, companyId)
                .orElseThrow(() -> new ResourceNotFoundException("No alert found for this ID!"));
        Product product = stockNotificationService.lockProductForRule(productId);
        Alert entity = findAlertForUpdate(id);
        if (!Objects.equals(entity.getProduct().getId(), product.getId())) {
            throw new ConflictException(
                    "ALERT_CHANGED_CONCURRENTLY",
                    "Alert product changed while it was being deleted; reload and try again.");
        }
        alertRepository.delete(entity);
    }

    private void setAlertFields(Alert entity, AlertRequestDTO dto, Product product) {
        Long currentAssignedAdminId = entity.getAssignedAdmin() == null ? null : entity.getAssignedAdmin().getId();
        if (!canManageAssignments() && !Objects.equals(currentAssignedAdminId, dto.getAssignedAdminId())) {
            throw new AccessDeniedException("Only company owners and administrators can change alert assignment!");
        }

        entity.setProduct(product);
        if (!Objects.equals(currentAssignedAdminId, dto.getAssignedAdminId())) {
            entity.setAssignedAdmin(dto.getAssignedAdminId() == null ? null : findAssignableAdmin(dto.getAssignedAdminId()));
        }
        entity.setType(dto.getType());
        entity.setMinimumQuantity(dto.getMinimumQuantity());
        entity.setMessage(dto.getMessage());
    }

    private Administrator findAssignableAdmin(Long adminId) {
        Administrator administrator = findAdministrator(adminId);
        CompanyRole role = membershipRepository.findByCompanyIdAndUserIdAndActiveTrue(
                        currentCompany.getId(), administrator.getUser().getId())
                .map(membership -> membership.getRole())
                .orElseThrow(() -> new ResourceNotFoundException("No active administrator found for this company!"));
        if (role != CompanyRole.COMPANY_OWNER && role != CompanyRole.ADMIN) {
            throw new ResourceNotFoundException("No assignable administrator found for this company!");
        }
        return administrator;
    }

    private boolean canManageAssignments() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        return authentication != null && authentication.getAuthorities().stream()
                .anyMatch(authority -> authority.getAuthority().equals("ROLE_OWNER")
                        || authority.getAuthority().equals("ROLE_ADMIN"));
    }

    private Administrator findAdminFromToken() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication != null && authentication.getPrincipal() instanceof TenantPrincipal principal) {
            return administratorRepository.findByUserId(principal.getUserId())
                    .orElseThrow(() -> new ResourceNotFoundException("Administrator not found!"));
        }

        return administratorRepository.findByLogin(authentication.getName())
                .orElseThrow(() -> new ResourceNotFoundException("Administrator not found!"));
    }

    private Alert findAlert(Long id) {
        return alertRepository.findByIdAndCompanyId(id, currentCompany.getId())
                .orElseThrow(() -> new ResourceNotFoundException("No alert found for this ID!"));
    }

    private Alert findAlertForUpdate(Long id) {
        return alertRepository.findByIdAndCompanyIdForUpdate(id, currentCompany.getId())
                .orElseThrow(() -> new ResourceNotFoundException("No alert found for this ID!"));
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

    private AlertResponseDTO toResponseDTO(Alert entity) {
        AlertResponseDTO dto = new AlertResponseDTO();

        dto.setId(entity.getId());
        dto.setType(entity.getType());
        dto.setMinimumQuantity(entity.getMinimumQuantity());
        dto.setMessage(entity.getMessage());
        dto.setCreatedAt(entity.getCreatedAt());
        dto.setActive(entity.getActive());

        if (entity.getProduct() != null) {
            dto.setProductId(entity.getProduct().getId());
            dto.setProductName(entity.getProduct().getName());
        }

        if (entity.getCreatedBy() != null) {
            dto.setCreatedByAdminId(entity.getCreatedBy().getId());
            dto.setCreatedByAdminLogin(entity.getCreatedBy().getLogin());
            dto.setCreatedByAdminName(entity.getCreatedBy().getUser().getFirstName() + " " + entity.getCreatedBy().getUser().getLastName());
        }

        if (entity.getAssignedAdmin() != null) {
            dto.setAssignedAdminId(entity.getAssignedAdmin().getId());
            dto.setAssignedAdminLogin(entity.getAssignedAdmin().getLogin());
            dto.setAssignedAdminName(entity.getAssignedAdmin().getUser().getFirstName() + " " + entity.getAssignedAdmin().getUser().getLastName());
        }

        return dto;
    }
}
