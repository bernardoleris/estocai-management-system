package br.com.system.controllers;

import br.com.system.controllers.api.AlertApi;
import br.com.system.data.dto.request.AlertRequestDTO;
import br.com.system.data.dto.response.AlertResponseDTO;
import br.com.system.data.dto.response.AlertAssigneeResponseDTO;
import br.com.system.services.AlertServices;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/alerts")
public class AlertController implements AlertApi {

    private final AlertServices service;

    public AlertController(AlertServices service) { this.service = service; }

    @GetMapping(produces = MediaType.APPLICATION_JSON_VALUE)
    @Override
    public List<AlertResponseDTO> findAll() {
        return service.findAll();
    }

    @GetMapping(
            value = "/active",
            produces = MediaType.APPLICATION_JSON_VALUE
    )
    @Override
    public List<AlertResponseDTO> findActive() {
        return service.findActive();
    }

    @GetMapping(value = "/assignees", produces = MediaType.APPLICATION_JSON_VALUE)
    @Override
    public List<AlertAssigneeResponseDTO> findAssignees() {
        return service.findAssignees();
    }

    @GetMapping(
            value = "/admin/{adminId}",
            produces = MediaType.APPLICATION_JSON_VALUE
    )
    @Override
    public List<AlertResponseDTO> findByAdmin(@PathVariable Long adminId) {
        return service.findByAdmin(adminId);
    }

    @GetMapping(
            value = "/product/{productId}",
            produces = MediaType.APPLICATION_JSON_VALUE
    )
    @Override
    public List<AlertResponseDTO> findByProduct(@PathVariable Long productId) {
        return service.findByProduct(productId);
    }

    @GetMapping(
            value = "/{id}",
            produces = MediaType.APPLICATION_JSON_VALUE
    )
    @Override
    public AlertResponseDTO findById(@PathVariable("id") Long id) {
        return service.findById(id);
    }

    @PostMapping(
            consumes = MediaType.APPLICATION_JSON_VALUE,
            produces = MediaType.APPLICATION_JSON_VALUE
    )
    @Override
    public ResponseEntity<AlertResponseDTO> create(@RequestBody @Valid AlertRequestDTO alert) {
        return ResponseEntity.status(HttpStatus.CREATED).body(service.create(alert));
    }

    @PutMapping(
            value = "/{id}",
            consumes = MediaType.APPLICATION_JSON_VALUE,
            produces = MediaType.APPLICATION_JSON_VALUE
    )
    @Override
    public AlertResponseDTO update(
            @PathVariable("id") Long id,
            @RequestBody @Valid AlertRequestDTO alert) {
        return service.update(id, alert);
    }

    @PatchMapping(value = "/{id}/activate", produces = MediaType.APPLICATION_JSON_VALUE)
    @Override
    public ResponseEntity<AlertResponseDTO> activate(@PathVariable("id") Long id) {
        return ResponseEntity.ok(service.activate(id));
    }

    @PatchMapping(value = "/{id}/deactivate")
    @Override
    public ResponseEntity<Void> deactivate(@PathVariable("id") Long id) {
        service.deactivate(id);
        return ResponseEntity.noContent().build();
    }

    @DeleteMapping(value = "/{id}")
    @Override
    public ResponseEntity<?> delete(@PathVariable("id") Long id) {
        service.delete(id);
        return ResponseEntity.noContent().build();
    }
}
