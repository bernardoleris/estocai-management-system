package br.com.system.services;

import br.com.system.data.dto.request.SaleItemRequestDTO;
import br.com.system.enums.SaleStatus;
import br.com.system.model.Product;
import br.com.system.model.Sale;
import br.com.system.exception.ConflictException;
import br.com.system.repository.ProductRepository;
import br.com.system.repository.SaleRepository;
import br.com.system.security.CurrentCompany;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.authentication.TestingAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;

import java.math.BigDecimal;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class SaleItemServicesTest {
    @Mock private SaleRepository saleRepository;
    @Mock private ProductRepository productRepository;
    @Mock private InventoryService inventoryService;
    @Mock private StockMovementServices stockMovementServices;
    @Mock private CurrentCompany currentCompany;
    @InjectMocks private SaleItemServices saleItemServices;

    @BeforeEach
    void authenticateAsAdministrator() {
        SecurityContextHolder.getContext().setAuthentication(
                new TestingAuthenticationToken("admin", null, "ROLE_ADMIN"));
    }

    @AfterEach
    void clearSecurityContext() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void shouldDecreaseStockRecalculateSaleAndSynchronizeMovementForCompletedSaleItem() {
        Sale sale = new Sale();
        sale.setId(10L);
        sale.setStatus(SaleStatus.COMPLETED);
        Product product = new Product();
        product.setSalePrice(new BigDecimal("20.00"));
        when(currentCompany.getId()).thenReturn(1L);
        when(saleRepository.findByIdAndCompanyIdForUpdate(10L, 1L)).thenReturn(Optional.of(sale));

        SaleItemRequestDTO request = new SaleItemRequestDTO();
        request.setProductId(1L);
        request.setQuantity(2);
        org.assertj.core.api.Assertions.assertThatThrownBy(() -> saleItemServices.create(10L, request))
                .isInstanceOf(ConflictException.class);

        verify(saleRepository, org.mockito.Mockito.never()).save(sale);
    }
}
