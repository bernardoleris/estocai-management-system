package br.com.system.services;

import br.com.system.data.dto.request.ClientRequestDTO;
import br.com.system.data.dto.response.AddressResponseDTO;
import br.com.system.data.dto.response.ClientResponseDTO;
import br.com.system.enums.DocumentType;
import br.com.system.exception.BusinessException;
import br.com.system.exception.ConflictException;
import br.com.system.exception.DuplicateResourceException;
import br.com.system.exception.ResourceNotFoundException;
import br.com.system.mapper.ObjectMapper;
import br.com.system.model.Address;
import br.com.system.model.Client;
import br.com.system.repository.AddressRepository;
import br.com.system.repository.ClientRepository;
import br.com.system.repository.CompanyRepository;
import br.com.system.repository.SaleRepository;
import br.com.system.security.CurrentCompany;
import br.com.system.security.OperationAuthorization;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.util.logging.Logger;

@Service
public class ClientServices {
    private final Logger logger = Logger.getLogger(ClientServices.class.getName());

    private final ClientRepository clientRepository;

    private final AddressRepository addressRepository;

    private final CompanyRepository companyRepository;

    private final SaleRepository saleRepository;

    private final CurrentCompany currentCompany;

    public ClientServices(
            ClientRepository clientRepository,
            AddressRepository addressRepository,
            CompanyRepository companyRepository,
            SaleRepository saleRepository,
            CurrentCompany currentCompany) {
        this.clientRepository = clientRepository;
        this.addressRepository = addressRepository;
        this.companyRepository = companyRepository;
        this.saleRepository = saleRepository;
        this.currentCompany = currentCompany;
    }

    @Transactional(readOnly = true)
    public Page<ClientResponseDTO> findAll(Pageable pageable) {
        logger.info("Finding clients!");

        return clientRepository.findByCompanyId(currentCompany.getId(), pageable)
                .map(this::toResponseDTO);
    }

    @Transactional(readOnly = true)
    public ClientResponseDTO findById(Long id) {
        logger.info("Finding one client!");

        return toResponseDTO(findEntityById(id));
    }

    @Transactional
    public ClientResponseDTO create(ClientRequestDTO dto) {
        logger.info("Creating one client!");

        validateDocumentNumber(dto);

        Long companyId = currentCompany.getId();
        if (clientRepository.existsByCompanyIdAndEmail(companyId, dto.getEmail())) {
            throw new DuplicateResourceException("Email already registered!");
        }
        if (clientRepository.existsByCompanyIdAndDocumentNumber(companyId, dto.getDocumentNumber())) {
            throw new DuplicateResourceException("Document number already registered!");
        }

        // cria o endereço se foi informado
        Address address = null;
        if (dto.getAddress() != null) {
            address = new Address();
            setAddressFields(address, dto);
            address.setCompany(companyRepository.getReferenceById(companyId));
            addressRepository.save(address);
        }

        // cria o client
        Client entity = new Client();
        applyContactFields(entity, dto);
        entity.setActive(true);
        entity.setDocumentType(dto.getDocumentType());
        entity.setDocumentNumber(dto.getDocumentNumber());
        entity.setBirthDate(dto.getBirthDate());
        entity.setAddress(address);
        entity.setCompany(companyRepository.getReferenceById(companyId));

        return toResponseDTO(clientRepository.save(entity));
    }

    @Transactional
    public ClientResponseDTO update(Long id, ClientRequestDTO dto) {
        logger.info("Updating one client!");

        Client entity = findEntityById(id);
        validateDocumentNumber(dto);

        Long companyId = currentCompany.getId();
        if (clientRepository.existsByCompanyIdAndEmailAndIdNot(companyId, dto.getEmail(), id)) {
            throw new DuplicateResourceException("Email already registered!");
        }

        if (clientRepository.existsByCompanyIdAndDocumentNumberAndIdNot(
                companyId, dto.getDocumentNumber(), id)) {
            throw new DuplicateResourceException("Document number already registered!");
        }

        applyContactFields(entity, dto);
        entity.setDocumentType(dto.getDocumentType());
        entity.setDocumentNumber(dto.getDocumentNumber());
        entity.setBirthDate(dto.getBirthDate());

        return toResponseDTO(clientRepository.save(entity));
    }

    @Transactional
    public void toggleActive(Long id) {
        OperationAuthorization.requireOwnerOrAdmin();
        logger.info("Toggling client active status!");

        Client entity = findEntityById(id);
        entity.setActive(!Boolean.TRUE.equals(entity.getActive()));
        clientRepository.save(entity);
    }

    @Transactional
    public void delete(Long id) {
        OperationAuthorization.requireOwnerOrAdmin();
        Long companyId = currentCompany.getId();
        Client client = clientRepository.findByIdAndCompanyIdForUpdate(id, companyId)
                .orElseThrow(() -> new ResourceNotFoundException("No client found for this ID!"));

        if (saleRepository.existsByClientIdAndCompanyIdNot(id, companyId)) {
            throw new ConflictException("CLIENT_DATA_INTEGRITY_CONFLICT", "Client has sale references outside the active company and cannot be deleted.");
        }
        if (saleRepository.existsByCompanyIdAndClientId(companyId, id)) {
            throw new ConflictException("CLIENT_HAS_SALES", "Client has sales history and cannot be deleted; deactivate it instead.");
        }

        Address address = client.getAddress();
        if (address != null && !java.util.Objects.equals(address.getCompany().getId(), companyId)) {
            throw new ConflictException("CLIENT_DATA_INTEGRITY_CONFLICT", "Client address belongs to another company and cannot be removed.");
        }

        clientRepository.delete(client);
        clientRepository.flush();
        if (address != null) {
            addressRepository.delete(address);
        }
    }

    // ─── Métodos internos ─────────────────────────────────────────────────────

    private void validateDocumentNumber(ClientRequestDTO dto) {
        if (dto.getDocumentType() == DocumentType.CPF &&
                dto.getDocumentNumber().length() != 11) {
            throw new BusinessException("CPF must have exactly 11 digits!");
        }

        if (dto.getDocumentType() == DocumentType.CNPJ &&
                dto.getDocumentNumber().length() != 14) {
            throw new BusinessException("CNPJ must have exactly 14 digits!");
        }
    }

    private void setAddressFields(Address address, ClientRequestDTO dto) {
        address.setStreet(dto.getAddress().getStreet());
        address.setNumber(dto.getAddress().getNumber());
        address.setComplement(dto.getAddress().getComplement());
        address.setNeighborhood(dto.getAddress().getNeighborhood());
        address.setCity(dto.getAddress().getCity());
        address.setState(dto.getAddress().getState());
        address.setZipCode(dto.getAddress().getZipCode());
    }

    private void applyContactFields(Client entity, ClientRequestDTO dto) {
        entity.setFirstName(dto.getFirstName());
        entity.setLastName(dto.getLastName());
        entity.setEmail(dto.getEmail());
        entity.setPhone(dto.getPhone());
    }

    private Client findEntityById(Long id) {
        return clientRepository.findByIdAndCompanyId(id, currentCompany.getId())
                .orElseThrow(() -> new ResourceNotFoundException("No client found for this ID!"));
    }

    private ClientResponseDTO toResponseDTO(Client entity) {
        ClientResponseDTO dto = new ClientResponseDTO();
        dto.setId(entity.getId());
        dto.setDocumentType(entity.getDocumentType());
        dto.setDocumentNumber(entity.getDocumentNumber());
        dto.setBirthDate(entity.getBirthDate());

        dto.setFirstName(entity.getFirstName());
        dto.setLastName(entity.getLastName());
        dto.setEmail(entity.getEmail());
        dto.setPhone(entity.getPhone());
        dto.setActive(entity.getActive());

        if (entity.getAddress() != null) {
            dto.setAddress(ObjectMapper.parseObject(entity.getAddress(), AddressResponseDTO.class));
        }

        return dto;
    }
}
