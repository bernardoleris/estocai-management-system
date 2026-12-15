package br.com.system.controllers.api;

import br.com.system.data.dto.request.SaleCancellationRequestDTO;
import br.com.system.data.dto.request.SaleRequestDTO;
import br.com.system.data.dto.response.SaleResponseDTO;
import br.com.system.enums.SaleStatus;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.Parameters;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.responses.ApiResponses;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestBody;

@Tag(name = "Sale", description = "Endpoints for sale management.")
public interface SaleApi {
    @Operation(summary = "List sales history", description = "Returns completed and canceled sales paginated; pending drafts are listed by status.")
    @ApiResponses({
            @ApiResponse(responseCode = "200", description = "Sales found", content = @Content),
            @ApiResponse(responseCode = "500", description = "Internal server error", content = @Content)
    })
    @Parameters({
            @Parameter(name = "page", description = "Page number (0-based)", example = "0"),
            @Parameter(name = "size", description = "Items per page", example = "20"),
            @Parameter(name = "sort", description = "Sort field and direction", example = "date,desc")
    })
    Page<SaleResponseDTO> findAll(
            @Parameter(hidden = true)
            @PageableDefault(size = 20, sort = "date") Pageable pageable);

    @Operation(summary = "List sales by status", description = "Returns sales filtered by status paginated.")
    @ApiResponses({
            @ApiResponse(responseCode = "200", description = "Sales found", content = @Content),
            @ApiResponse(responseCode = "500", description = "Internal server error", content = @Content)
    })
    @Parameters({
            @Parameter(name = "page", description = "Page number (0-based)", example = "0"),
            @Parameter(name = "size", description = "Items per page", example = "20"),
            @Parameter(name = "sort", description = "Sort field and direction", example = "date,desc")
    })
    Page<SaleResponseDTO> findByStatus(
            @PathVariable("status") SaleStatus status,
            @Parameter(hidden = true)
            @PageableDefault(size = 20, sort = "date") Pageable pageable);

    @Operation(summary = "List sales by administrator", description = "Returns sales linked to the informed administrator paginated.")
    @ApiResponses({
            @ApiResponse(responseCode = "200", description = "Sales found", content = @Content),
            @ApiResponse(responseCode = "404", description = "Administrator not found", content = @Content),
            @ApiResponse(responseCode = "500", description = "Internal server error", content = @Content)
    })
    @Parameters({
            @Parameter(name = "page", description = "Page number (0-based)", example = "0"),
            @Parameter(name = "size", description = "Items per page", example = "20"),
            @Parameter(name = "sort", description = "Sort field and direction", example = "date,desc")
    })
    Page<SaleResponseDTO> findByAdmin(
            @PathVariable("adminId") Long adminId,
            @Parameter(hidden = true)
            @PageableDefault(size = 20, sort = "date") Pageable pageable);

    @Operation(summary = "List sales by client", description = "Returns sales linked to the informed client paginated.")
    @ApiResponses({
            @ApiResponse(responseCode = "200", description = "Sales found", content = @Content),
            @ApiResponse(responseCode = "404", description = "Client not found", content = @Content),
            @ApiResponse(responseCode = "500", description = "Internal server error", content = @Content)
    })
    @Parameters({
            @Parameter(name = "page", description = "Page number (0-based)", example = "0"),
            @Parameter(name = "size", description = "Items per page", example = "20"),
            @Parameter(name = "sort", description = "Sort field and direction", example = "date,desc")
    })
    Page<SaleResponseDTO> findByClient(
            @PathVariable("clientId") Long clientId,
            @Parameter(hidden = true)
            @PageableDefault(size = 20, sort = "date") Pageable pageable);

    @Operation(summary = "Get sale by id", description = "Returns the sale for the informed id.")
    @ApiResponses({
            @ApiResponse(responseCode = "200", description = "Sale found",
                    content = @Content(mediaType = "application/json",
                            schema = @Schema(implementation = SaleResponseDTO.class))),
            @ApiResponse(responseCode = "404", description = "Sale not found", content = @Content),
            @ApiResponse(responseCode = "500", description = "Internal server error", content = @Content)
    })
    SaleResponseDTO findById(@PathVariable("id") Long id);

    @Operation(summary = "Create sale", description = "Creates a new sale.")
    @ApiResponses({
            @ApiResponse(responseCode = "201", description = "Sale created successfully",
                    content = @Content(mediaType = "application/json",
                            schema = @Schema(implementation = SaleResponseDTO.class))),
            @ApiResponse(responseCode = "400", description = "Invalid request", content = @Content),
            @ApiResponse(responseCode = "500", description = "Internal server error", content = @Content)
    })
    ResponseEntity<SaleResponseDTO> create(@RequestBody SaleRequestDTO sale);

    @Operation(summary = "Update sale", description = "Updates the sale.")
    @ApiResponses({
            @ApiResponse(responseCode = "200", description = "Sale updated successfully",
                    content = @Content(mediaType = "application/json",
                            schema = @Schema(implementation = SaleResponseDTO.class))),
            @ApiResponse(responseCode = "400", description = "Invalid request", content = @Content),
            @ApiResponse(responseCode = "404", description = "Sale not found", content = @Content),
            @ApiResponse(responseCode = "500", description = "Internal server error", content = @Content)
    })
    SaleResponseDTO update(@PathVariable("id") Long id, @RequestBody SaleRequestDTO sale);

    @Operation(summary = "Cancel sale", description = "Cancels a completed sale while preserving its stock movement history. A reason is required.")
    @ApiResponses({
            @ApiResponse(responseCode = "200", description = "Sale cancelled successfully",
                    content = @Content(mediaType = "application/json",
                            schema = @Schema(implementation = SaleResponseDTO.class))),
            @ApiResponse(responseCode = "400", description = "Cancellation reason is required", content = @Content),
            @ApiResponse(responseCode = "403", description = "Operation not permitted", content = @Content),
            @ApiResponse(responseCode = "404", description = "Sale not found", content = @Content),
            @ApiResponse(responseCode = "409", description = "Sale already canceled or its state conflicts", content = @Content),
            @ApiResponse(responseCode = "500", description = "Internal server error", content = @Content)
    })
    SaleResponseDTO cancel(@PathVariable("id") Long id, @RequestBody SaleCancellationRequestDTO request);

    @Operation(summary = "Discard draft", description = "Discards a pending sale draft.")
    @ApiResponses({
            @ApiResponse(responseCode = "204", description = "Draft discarded successfully", content = @Content),
            @ApiResponse(responseCode = "403", description = "Only the draft creator or a company owner/administrator may discard it", content = @Content),
            @ApiResponse(responseCode = "404", description = "Sale not found", content = @Content),
            @ApiResponse(responseCode = "409", description = "Sale is not a pending draft or has stock history", content = @Content),
            @ApiResponse(responseCode = "500", description = "Internal server error", content = @Content)
    })
    ResponseEntity<?> delete(@PathVariable("id") Long id);
}
