package br.com.system.controllers;

import br.com.system.data.dto.response.CompanyReceiptDataDTO;
import br.com.system.services.CompanySettingsService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.responses.ApiResponses;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/company/receipt-data")
public class CompanyReceiptController {
    private final CompanySettingsService service;

    public CompanyReceiptController(CompanySettingsService service) {
        this.service = service;
    }

    @GetMapping
    @Operation(summary = "Get active company identification for a sale receipt")
    @ApiResponses({
            @ApiResponse(responseCode = "200", description = "Company receipt data retrieved"),
            @ApiResponse(responseCode = "401", description = "Authentication required"),
            @ApiResponse(responseCode = "403", description = "Active company membership required")
    })
    public CompanyReceiptDataDTO findCurrent() {
        return service.findReceiptData();
    }
}
