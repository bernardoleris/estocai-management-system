package br.com.system.data.dto.request;

import br.com.system.validation.TextLimits;
import jakarta.validation.constraints.*;
import lombok.EqualsAndHashCode;
import lombok.Getter;
import lombok.Setter;

import java.io.Serial;
import java.io.Serializable;
import java.math.BigDecimal;

@Getter
@Setter
@EqualsAndHashCode
public class ProductRequestDTO implements Serializable {
    @Serial
    private static final long serialVersionUID = 1L;

    @NotBlank(message = "Name is required")
    @Size(max = TextLimits.PRODUCT_NAME, message = "Name must have at most " + TextLimits.PRODUCT_NAME + " characters")
    private String name;

    @Size(max = TextLimits.PRODUCT_DESCRIPTION, message = "Description must have at most " + TextLimits.PRODUCT_DESCRIPTION + " characters")
    private String description;

    @Size(max = 50, message = "Barcode must have at most 50 characters")
    private String barcode;

    @NotNull(message = "Purchase price is required")
    @DecimalMin(value = "0.00", message = "Purchase price must be greater than or equal to zero")
    private BigDecimal purchasePrice;

    @NotNull(message = "Sale price is required")
    @DecimalMin(value = "0.01", message = "Sale price must be greater than zero")
    private BigDecimal salePrice;

    @NotNull(message = "Quantity is required")
    @PositiveOrZero(message = "Quantity must be greater than or equal to zero")
    private Integer quantity;

    @NotNull(message = "Category is required")
    private Long categoryId;

    @NotNull(message = "Brand is required")
    private Long brandId;

    private Long supplierId;

    public ProductRequestDTO() {}
}
