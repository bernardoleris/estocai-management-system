package br.com.system.data.dto.request;

import br.com.system.enums.ExitReason;
import br.com.system.enums.MovementType;
import br.com.system.validation.TextLimits;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.EqualsAndHashCode;
import lombok.Getter;
import lombok.Setter;

import java.io.Serial;
import java.io.Serializable;
import java.util.List;

@Getter
@Setter
@EqualsAndHashCode
public class StockMovementRequestDTO implements Serializable {
    @Serial
    private static final long serialVersionUID = 1L;

    private Long supplierId;

    @NotNull(message = "Movement type is required")
    private MovementType type;

    private ExitReason exitReason;

    @Size(max = TextLimits.STOCK_MOVEMENT_REASON, message = "Reason must have at most " + TextLimits.STOCK_MOVEMENT_REASON + " characters")
    private String reason;

    @Size(max = TextLimits.STOCK_MOVEMENT_OBSERVATION, message = "Observation must have at most " + TextLimits.STOCK_MOVEMENT_OBSERVATION + " characters")
    private String observation;

    @NotEmpty(message = "At least one item is required")
    @Valid
    private List<StockMovementItemRequestDTO> items;

    public StockMovementRequestDTO() {}
}
