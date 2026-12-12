package br.com.system.services;

import br.com.system.data.dto.response.StockNotificationResponseDTO;
import br.com.system.enums.AlertType;
import br.com.system.exception.ResourceNotFoundException;
import br.com.system.model.Alert;
import br.com.system.model.CompanyMembership;
import br.com.system.model.Product;
import br.com.system.model.StockNotification;
import br.com.system.model.StockNotificationRecipient;
import br.com.system.repository.AlertRepository;
import br.com.system.repository.CompanyMembershipRepository;
import br.com.system.repository.ProductRepository;
import br.com.system.repository.StockNotificationRecipientRepository;
import br.com.system.repository.StockNotificationRepository;
import br.com.system.security.CurrentCompany;
import jakarta.persistence.EntityManager;
import jakarta.persistence.LockModeType;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import java.time.LocalDateTime;
import java.util.List;

@Service
public class StockNotificationService {
    private final AlertRepository alertRepository;
    private final ProductRepository productRepository;
    private final StockNotificationRepository notificationRepository;
    private final StockNotificationRecipientRepository recipientRepository;
    private final CompanyMembershipRepository membershipRepository;
    private final CurrentCompany currentCompany;
    private final EntityManager entityManager;
    private final NotificationStreamService notificationStreamService;

    public StockNotificationService(
            AlertRepository alertRepository,
            ProductRepository productRepository,
            StockNotificationRepository notificationRepository,
            StockNotificationRecipientRepository recipientRepository,
            CompanyMembershipRepository membershipRepository,
            CurrentCompany currentCompany,
            EntityManager entityManager,
            NotificationStreamService notificationStreamService) {
        this.alertRepository = alertRepository;
        this.productRepository = productRepository;
        this.notificationRepository = notificationRepository;
        this.recipientRepository = recipientRepository;
        this.membershipRepository = membershipRepository;
        this.currentCompany = currentCompany;
        this.entityManager = entityManager;
        this.notificationStreamService = notificationStreamService;
    }

    @Transactional
    public void notifyIfCurrentlyTriggered(Alert rule) {
        Product product = lockAndRefresh(rule.getProduct());
        rule.setProduct(product);
        if (Boolean.TRUE.equals(rule.getActive()) && isTriggered(rule, product.getQuantity())) {
            createNotification(rule, product.getQuantity());
        }
    }

    @Transactional
    public void checkStockTransition(Product product, int quantityBefore, int quantityAfter) {
        List<Alert> rules = alertRepository.findActiveRulesForStockChange(
                product.getCompany().getId(), product.getId());
        for (Alert rule : rules) {
            if (!isTriggered(rule, quantityBefore) && isTriggered(rule, quantityAfter)) {
                createNotification(rule, quantityAfter);
            }
        }
    }

    @Transactional
    public Product lockProductForRule(Product product) {
        return lockAndRefresh(product);
    }

    @Transactional
    public Product lockProductForRule(Long productId) {
        Product product = productRepository.findByIdAndCompanyId(productId, currentCompany.getId())
                .orElseThrow(() -> new ResourceNotFoundException("No product found for this alert!"));
        return lockAndRefresh(product);
    }

    @Transactional(readOnly = true)
    public List<StockNotificationResponseDTO> findUnread() {
        return recipientRepository.findUnreadForMembership(
                        currentCompany.getMembershipId(), currentCompany.getId())
                .stream()
                .map(this::toResponse)
                .toList();
    }

    public SseEmitter subscribeToNotifications() {
        return notificationStreamService.subscribe(currentCompany.getMembershipId());
    }

    @Transactional
    public StockNotificationResponseDTO markAsRead(Long notificationId) {
        StockNotificationRecipient recipient = recipientRepository.findForMembership(
                        notificationId, currentCompany.getMembershipId(), currentCompany.getId())
                .orElseThrow(() -> new ResourceNotFoundException("No notification found for this membership!"));
        if (recipient.getReadAt() == null) {
            recipient.setReadAt(LocalDateTime.now());
            recipientRepository.save(recipient);
            notificationStreamService.publishAfterCommit(
                    List.of(currentCompany.getMembershipId()), recipient.getNotification().getId());
        }
        return toResponse(recipient);
    }

    private void createNotification(Alert rule, int quantityAtTrigger) {
        StockNotification notification = new StockNotification();
        notification.setAlert(rule);
        notification.setProduct(rule.getProduct());
        notification.setCompany(rule.getCompany());
        notification.setType(rule.getType());
        notification.setMinimumQuantity(rule.getMinimumQuantity());
        notification.setMessage(rule.getMessage());
        notification.setQuantityAtTrigger(quantityAtTrigger);
        StockNotification savedNotification = notificationRepository.save(notification);

        List<CompanyMembership> recipients = rule.getAssignedAdmin() == null
                ? membershipRepository.findByCompanyIdOrderByIdAsc(rule.getCompany().getId()).stream()
                    .filter(membership -> Boolean.TRUE.equals(membership.getActive()))
                    .toList()
                : membershipRepository.findByCompanyIdAndUserIdAndActiveTrue(
                        rule.getCompany().getId(), rule.getAssignedAdmin().getUser().getId())
                    .map(List::of)
                    .orElseGet(List::of);

        recipientRepository.saveAll(recipients.stream().map(membership -> {
            StockNotificationRecipient recipient = new StockNotificationRecipient();
            recipient.setNotification(savedNotification);
            recipient.setMembership(membership);
            return recipient;
        }).toList());
        notificationStreamService.publishAfterCommit(
                recipients.stream().map(CompanyMembership::getId).toList(), savedNotification.getId());
    }

    private boolean isTriggered(Alert rule, int quantity) {
        return rule.getType() == AlertType.OUT_OF_STOCK
                ? quantity == 0
                : quantity <= rule.getMinimumQuantity();
    }

    private Product lockAndRefresh(Product product) {
        Product locked = productRepository.findByIdAndCompanyIdForUpdate(
                        product.getId(), product.getCompany().getId())
                .orElseThrow(() -> new ResourceNotFoundException("No product found for this alert!"));
        entityManager.refresh(locked, LockModeType.PESSIMISTIC_WRITE);
        return locked;
    }

    private StockNotificationResponseDTO toResponse(StockNotificationRecipient recipient) {
        StockNotification notification = recipient.getNotification();
        StockNotificationResponseDTO dto = new StockNotificationResponseDTO();
        dto.setId(notification.getId());
        dto.setAlertId(notification.getAlert() == null ? null : notification.getAlert().getId());
        dto.setProductId(notification.getProduct().getId());
        dto.setProductName(notification.getProduct().getName());
        dto.setType(notification.getType());
        dto.setMinimumQuantity(notification.getMinimumQuantity());
        dto.setQuantityAtTrigger(notification.getQuantityAtTrigger());
        dto.setMessage(notification.getMessage());
        dto.setCreatedAt(notification.getCreatedAt());
        dto.setReadAt(recipient.getReadAt());
        return dto;
    }
}
