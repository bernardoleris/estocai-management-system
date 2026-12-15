package br.com.system.controllers.api;

import br.com.system.data.dto.request.ClientRequestDTO;
import br.com.system.data.dto.response.ClientResponseDTO;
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

@Tag(name = "Client", description = "Endpoints for company-scoped commercial client records.")
public interface ClientApi {
    @Operation(summary = "Delete client", description = "Permanently deletes a client without sales and removes the client's exclusive address.")
    @ApiResponses({
            @ApiResponse(responseCode = "204", description = "Client deleted", content = @Content),
            @ApiResponse(responseCode = "403", description = "Only company owners and administrators may delete clients", content = @Content),
            @ApiResponse(responseCode = "404", description = "Client not found", content = @Content),
            @ApiResponse(responseCode = "409", description = "Client has sales or an integrity conflict", content = @Content)
    })
    ResponseEntity<Void> delete(@PathVariable("id") Long id);

    @Operation(summary = "List clients", description = "Returns all clients paginated.")
    @ApiResponses({
            @ApiResponse(responseCode = "200", description = "Clients found", content = @Content),
            @ApiResponse(responseCode = "500", description = "Internal server error", content = @Content)
    })
    @Parameters({
            @Parameter(name = "page", description = "Page number (0-based)", example = "0"),
            @Parameter(name = "size", description = "Items per page", example = "20"),
            @Parameter(name = "sort", description = "Sort field and direction", example = "id,asc")
    })
    Page<ClientResponseDTO> findAll(
            @Parameter(hidden = true)
            @PageableDefault(size = 20, sort = "id") Pageable pageable);

    @Operation(summary = "Get client by id", description = "Returns the client for the informed id.")
    @ApiResponses({
            @ApiResponse(responseCode = "200", description = "Client found",
                    content = @Content(mediaType = "application/json", schema = @Schema(implementation = ClientResponseDTO.class))),
            @ApiResponse(responseCode = "404", description = "Client not found", content = @Content),
            @ApiResponse(responseCode = "500", description = "Internal server error", content = @Content)
    })
    ClientResponseDTO findById(@PathVariable("id") Long id);

    @Operation(summary = "Create client", description = "Creates a new client.")
    @ApiResponses({
            @ApiResponse(responseCode = "201", description = "Client created successfully",
                    content = @Content(mediaType = "application/json", schema = @Schema(implementation = ClientResponseDTO.class))),
            @ApiResponse(responseCode = "400", description = "Invalid request", content = @Content),
            @ApiResponse(responseCode = "500", description = "Internal server error", content = @Content)
    })
    ResponseEntity<ClientResponseDTO> create(@RequestBody ClientRequestDTO client);

    @Operation(summary = "Update client", description = "Updates the client.")
    @ApiResponses({
            @ApiResponse(responseCode = "200", description = "Client updated successfully",
                    content = @Content(mediaType = "application/json", schema = @Schema(implementation = ClientResponseDTO.class))),
            @ApiResponse(responseCode = "400", description = "Invalid request", content = @Content),
            @ApiResponse(responseCode = "404", description = "Client not found", content = @Content),
            @ApiResponse(responseCode = "500", description = "Internal server error", content = @Content)
    })
    ClientResponseDTO update(@PathVariable("id") Long id, @RequestBody ClientRequestDTO client);

    @Operation(summary = "Toggle client active flag", description = "Toggles the commercial status of the client. This does not change any system account.")
    @ApiResponses({
            @ApiResponse(responseCode = "204", description = "Client updated successfully", content = @Content),
            @ApiResponse(responseCode = "403", description = "Operation not permitted", content = @Content),
            @ApiResponse(responseCode = "404", description = "Client not found", content = @Content),
            @ApiResponse(responseCode = "500", description = "Internal server error", content = @Content)
    })
    ResponseEntity<?> toggleActive(@PathVariable("id") Long id);
}
