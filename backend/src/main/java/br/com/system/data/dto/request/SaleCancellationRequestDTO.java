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
public class SaleCancellationRequestDTO implements Serializable {
    @Serial
    private static final long serialVersionUID = 1L;

    @NotBlank(message = "Cancellation reason is required")
    @Size(max = TextLimits.SALE_CANCELLATION_REASON, message = "Cancellation reason must have at most " + TextLimits.SALE_CANCELLATION_REASON + " characters")
    private String reason;
}
