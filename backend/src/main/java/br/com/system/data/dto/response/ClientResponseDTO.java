package br.com.system.data.dto.response;

import br.com.system.enums.DocumentType;
import lombok.EqualsAndHashCode;
import lombok.Getter;
import lombok.Setter;

import java.io.Serial;
import java.io.Serializable;
import java.time.LocalDate;

@Getter
@Setter
@EqualsAndHashCode
public class ClientResponseDTO implements Serializable {
    @Serial
    private static final long serialVersionUID = 1L;

    private Long id;
    private String firstName;
    private String lastName;
    private String email;
    private String phone;
    private Boolean active;
    private DocumentType documentType;
    private String documentNumber;
    private LocalDate birthDate;
    private AddressResponseDTO address;

    public ClientResponseDTO() {}
}
