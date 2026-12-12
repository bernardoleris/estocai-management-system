package br.com.system.controllers;

import br.com.system.controllers.api.BrandApi;
import br.com.system.data.dto.request.BrandRequestDTO;
import br.com.system.data.dto.response.BrandResponseDTO;
import br.com.system.services.BrandServices;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/brands")
public class BrandController implements BrandApi {

    private final BrandServices service;

    public BrandController(BrandServices service) {
        this.service = service;
    }

    @GetMapping(produces = MediaType.APPLICATION_JSON_VALUE)
    @Override
    public List<BrandResponseDTO> findAll() {
        return service.findAll();
    }

    @GetMapping(value = "/active", produces = MediaType.APPLICATION_JSON_VALUE)
    @Override
    public List<BrandResponseDTO> findActive() {
        return service.findActive();
    }

    @GetMapping(
            value = "/{id}",
            produces = MediaType.APPLICATION_JSON_VALUE
    )
    @Override
    public BrandResponseDTO findById(@PathVariable("id") Long id) {
        return service.findById(id);
    }

    @PostMapping(
            consumes = MediaType.APPLICATION_JSON_VALUE,
            produces = MediaType.APPLICATION_JSON_VALUE
    )
    @Override
    public ResponseEntity<BrandResponseDTO> create(@RequestBody @Valid BrandRequestDTO brand) {
        return ResponseEntity.status(HttpStatus.CREATED).body(service.create(brand));
    }

    @PutMapping(
            value = "/{id}",
            consumes = MediaType.APPLICATION_JSON_VALUE,
            produces = MediaType.APPLICATION_JSON_VALUE
    )
    @Override
    public BrandResponseDTO update(
            @PathVariable("id") Long id,
            @RequestBody @Valid BrandRequestDTO brand) {
        return service.update(id, brand);
    }

    @DeleteMapping(value = "/{id}")
    @Override
    public ResponseEntity<?> delete(@PathVariable("id") Long id) {
        service.delete(id);
        return ResponseEntity.noContent().build();
    }

    @PatchMapping("/{id}/toggle-active")
    @Override
    public ResponseEntity<Void> toggleActive(@PathVariable Long id) {
        service.toggleActive(id);
        return ResponseEntity.noContent().build();
    }
}
