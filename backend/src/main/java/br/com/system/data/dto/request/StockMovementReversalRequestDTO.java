package br.com.system.data.dto.request;

import br.com.system.validation.TextLimits;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.Setter;

import java.io.Serial;
import java.io.Serializable;

@Getter
@Setter
public class StockMovementReversalRequestDTO implements Serializable {
    @Serial
    private static final long serialVersionUID = 1L;

    @NotBlank(message = "Reversal reason is required")
    @Size(max = TextLimits.STOCK_MOVEMENT_REASON,
            message = "Reversal reason must have at most " + TextLimits.STOCK_MOVEMENT_REASON + " characters")
    private String reason;
}
