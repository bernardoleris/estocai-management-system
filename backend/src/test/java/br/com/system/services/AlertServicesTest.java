package br.com.system.services;

import br.com.system.model.Alert;
import br.com.system.repository.AlertRepository;
import br.com.system.security.CurrentCompany;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class AlertServicesTest {
    @Mock
    private AlertRepository alertRepository;

    @Mock
    private CurrentCompany currentCompany;

    @InjectMocks
    private AlertServices alertServices;

    @Test
    void shouldReturnAlertsForTheActiveCompany() {
        Alert alert = new Alert();
        alert.setId(1L);
        when(currentCompany.getId()).thenReturn(1L);
        when(alertRepository.findByCompanyId(1L)).thenReturn(List.of(alert));

        assertThat(alertServices.findAll()).hasSize(1);
    }
}
