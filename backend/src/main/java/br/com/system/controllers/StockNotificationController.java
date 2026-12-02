package br.com.system.controllers;

import br.com.system.controllers.api.StockNotificationApi;
import br.com.system.data.dto.response.StockNotificationResponseDTO;
import br.com.system.services.StockNotificationService;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;
import jakarta.servlet.http.HttpServletResponse;

import java.util.List;

@RestController
@RequestMapping("/notifications")
public class StockNotificationController implements StockNotificationApi {
    private final StockNotificationService service;

    public StockNotificationController(StockNotificationService service) {
        this.service = service;
    }

    @GetMapping(value = "/unread", produces = MediaType.APPLICATION_JSON_VALUE)
    @Override
    public List<StockNotificationResponseDTO> findUnread() {
        return service.findUnread();
    }

    @GetMapping(value = "/stream", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    @Override
    public SseEmitter stream(HttpServletResponse response) {
        response.setHeader("Cache-Control", "no-cache, no-transform");
        response.setHeader("X-Accel-Buffering", "no");
        return service.subscribeToNotifications();
    }

    @PatchMapping(value = "/{id}/read", produces = MediaType.APPLICATION_JSON_VALUE)
    @Override
    public StockNotificationResponseDTO markAsRead(@PathVariable("id") Long id) {
        return service.markAsRead(id);
    }
}
