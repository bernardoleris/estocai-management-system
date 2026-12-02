package br.com.system.data.dto.response;

import br.com.system.enums.AlertType;
import lombok.Getter;
import lombok.Setter;

import java.time.LocalDateTime;

@Getter
@Setter
public class StockNotificationResponseDTO {
    private Long id;
    private Long alertId;
    private Long productId;
    private String productName;
    private AlertType type;
    private Integer minimumQuantity;
    private Integer quantityAtTrigger;
    private String message;
    private LocalDateTime createdAt;
    private LocalDateTime readAt;
}
