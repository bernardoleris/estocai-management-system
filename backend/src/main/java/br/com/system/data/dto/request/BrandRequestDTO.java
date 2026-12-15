package br.com.system.data.dto.request;

import br.com.system.validation.TextLimits;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.EqualsAndHashCode;
import lombok.Getter;
import lombok.Setter;

import java.io.Serial;
import java.io.Serializable;

@Getter
@Setter
@EqualsAndHashCode
public class BrandRequestDTO implements Serializable {
    @Serial
    private static final long serialVersionUID = 1L;

    @NotBlank(message = "Name is required")
    @Size(max = TextLimits.CATALOG_LABEL, message = "Name must have at most " + TextLimits.CATALOG_LABEL + " characters")
    private String name;

    public BrandRequestDTO() {}
}
