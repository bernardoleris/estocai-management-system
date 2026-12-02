package br.com.system.controllers.api;

import br.com.system.data.dto.response.StockNotificationResponseDTO;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.responses.ApiResponses;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.web.bind.annotation.PathVariable;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import java.util.List;

@Tag(name = "Notifications", description = "Company-scoped stock notifications for each membership.")
public interface StockNotificationApi {
    @Operation(summary = "List unread stock notifications for the active membership")
    @ApiResponses({
            @ApiResponse(responseCode = "200", description = "Unread notifications returned"),
            @ApiResponse(responseCode = "401", description = "Authentication required")
    })
    List<StockNotificationResponseDTO> findUnread();

    @Operation(summary = "Open an authenticated event stream for stock notifications")
    @ApiResponse(responseCode = "200", description = "Notification event stream opened")
    SseEmitter stream(HttpServletResponse response);

    @Operation(summary = "Mark a stock notification as read for the active membership")
    @ApiResponses({
            @ApiResponse(responseCode = "200", description = "Notification marked as read"),
            @ApiResponse(responseCode = "404", description = "Notification not found for this membership")
    })
    StockNotificationResponseDTO markAsRead(@PathVariable("id") Long id);
}
