package br.com.system.controllers.api;

import br.com.system.data.dto.request.AlertRequestDTO;
import br.com.system.data.dto.response.AlertResponseDTO;
import br.com.system.data.dto.response.AlertAssigneeResponseDTO;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.ArraySchema;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.responses.ApiResponses;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestBody;

import java.util.List;

@Tag(name = "Alert", description = "Endpoints for alert management.")
public interface AlertApi {

    @Operation(summary = "List alerts", description = "Returns all alerts.")
    @ApiResponses({
            @ApiResponse(responseCode = "200", description = "Alerts found",
                    content = @Content(mediaType = "application/json",
                            array = @ArraySchema(schema = @Schema(implementation = AlertResponseDTO.class)))),
            @ApiResponse(responseCode = "500", description = "Internal server error", content = @Content)
    })
    List<AlertResponseDTO> findAll();

    @Operation(summary = "List active alerts", description = "Returns all active alerts.")
    @ApiResponses({
            @ApiResponse(responseCode = "200", description = "Alerts found",
                    content = @Content(mediaType = "application/json",
                            array = @ArraySchema(schema = @Schema(implementation = AlertResponseDTO.class)))),
            @ApiResponse(responseCode = "500", description = "Internal server error", content = @Content)
    })
    List<AlertResponseDTO> findActive();

    @Operation(summary = "List assignable administrators", description = "Returns active owners and administrators in the active company.")
    @ApiResponses({
            @ApiResponse(responseCode = "200", description = "Alerts found",
                    content = @Content(mediaType = "application/json",
                            array = @ArraySchema(schema = @Schema(implementation = AlertAssigneeResponseDTO.class)))),
            @ApiResponse(responseCode = "500", description = "Internal server error", content = @Content)
    })
    List<AlertAssigneeResponseDTO> findAssignees();

    @Operation(summary = "List alerts by administrator", description = "Returns alerts linked to the informed administrator.")
    @ApiResponses({
            @ApiResponse(responseCode = "200", description = "Alerts found",
                    content = @Content(mediaType = "application/json",
                            array = @ArraySchema(schema = @Schema(implementation = AlertResponseDTO.class)))),
            @ApiResponse(responseCode = "404", description = "Administrator not found", content = @Content),
            @ApiResponse(responseCode = "500", description = "Internal server error", content = @Content)
    })
    List<AlertResponseDTO> findByAdmin(@PathVariable("adminId") Long adminId);

    @Operation(summary = "List alerts by product", description = "Returns alerts linked to the informed product.")
    @ApiResponses({
            @ApiResponse(responseCode = "200", description = "Alerts found",
                    content = @Content(mediaType = "application/json",
                            array = @ArraySchema(schema = @Schema(implementation = AlertResponseDTO.class)))),
            @ApiResponse(responseCode = "404", description = "Product not found", content = @Content),
            @ApiResponse(responseCode = "500", description = "Internal server error", content = @Content)
    })
    List<AlertResponseDTO> findByProduct(@PathVariable("productId") Long productId);

    @Operation(summary = "Get alert by id", description = "Returns the alert for the informed id.")
    @ApiResponses({
            @ApiResponse(responseCode = "200", description = "Alert found",
                    content = @Content(mediaType = "application/json",
                            schema = @Schema(implementation = AlertResponseDTO.class))),
            @ApiResponse(responseCode = "404", description = "Alert not found", content = @Content),
            @ApiResponse(responseCode = "500", description = "Internal server error", content = @Content)
    })
    AlertResponseDTO findById(@PathVariable("id") Long id);

    @Operation(summary = "Create alert", description = "Creates a new alert.")
    @ApiResponses({
            @ApiResponse(responseCode = "201", description = "Alert created successfully",
                    content = @Content(mediaType = "application/json",
                            schema = @Schema(implementation = AlertResponseDTO.class))),
            @ApiResponse(responseCode = "400", description = "Invalid request", content = @Content),
            @ApiResponse(responseCode = "500", description = "Internal server error", content = @Content)
    })
    ResponseEntity<AlertResponseDTO> create(@RequestBody AlertRequestDTO alert);

    @Operation(summary = "Update alert", description = "Updates the alert data.")
    @ApiResponses({
            @ApiResponse(responseCode = "200", description = "Alert updated successfully",
                    content = @Content(mediaType = "application/json",
                            schema = @Schema(implementation = AlertResponseDTO.class))),
            @ApiResponse(responseCode = "400", description = "Invalid request", content = @Content),
            @ApiResponse(responseCode = "404", description = "Alert not found", content = @Content),
            @ApiResponse(responseCode = "500", description = "Internal server error", content = @Content)
    })
    AlertResponseDTO update(@PathVariable("id") Long id, @RequestBody AlertRequestDTO alert);

    @Operation(summary = "Reactivate alert", description = "Reactivates an alert and evaluates its current stock condition.")
    @ApiResponses({
            @ApiResponse(responseCode = "200", description = "Alert reactivated",
                    content = @Content(mediaType = "application/json",
                            schema = @Schema(implementation = AlertResponseDTO.class))),
            @ApiResponse(responseCode = "403", description = "Only company owners and administrators can reactivate alerts", content = @Content),
            @ApiResponse(responseCode = "404", description = "Alert not found in the active company", content = @Content),
            @ApiResponse(responseCode = "409", description = "Alert changed concurrently; reload before retrying", content = @Content)
    })
    ResponseEntity<AlertResponseDTO> activate(@PathVariable("id") Long id);

    @Operation(summary = "Deactivate alert", description = "Deactivates the rule while preserving its notification history.")
    @ApiResponses({
            @ApiResponse(responseCode = "204", description = "Alert deactivated successfully", content = @Content),
            @ApiResponse(responseCode = "403", description = "Only the creator or a company owner/administrator may deactivate this alert", content = @Content),
            @ApiResponse(responseCode = "404", description = "Alert not found", content = @Content),
            @ApiResponse(responseCode = "500", description = "Internal server error", content = @Content)
    })
    ResponseEntity<Void> deactivate(@PathVariable("id") Long id);

    @Operation(summary = "Permanently delete alert", description = "Deletes the rule permanently while preserving generated notifications as historical records.")
    @ApiResponses({
            @ApiResponse(responseCode = "204", description = "Alert rule permanently deleted", content = @Content),
            @ApiResponse(responseCode = "403", description = "Only company owners and administrators can delete alert rules", content = @Content),
            @ApiResponse(responseCode = "404", description = "Alert not found in the active company", content = @Content)
    })
    ResponseEntity<?> delete(@PathVariable("id") Long id);
}
