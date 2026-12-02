package br.com.system.data.dto.response;

import lombok.AllArgsConstructor;
import lombok.Getter;

@Getter
@AllArgsConstructor
public class CompanyReceiptDataDTO {
    private String legalName;
    private String tradeName;
    private String documentNumber;
    private String email;
    private String phone;
    private String receiptAddress;
    private String timezone;
}
