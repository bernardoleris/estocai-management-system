package br.com.system.data.dto.response;

import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class AlertAssigneeResponseDTO {
    private Long id;
    private String login;
    private String name;
}
