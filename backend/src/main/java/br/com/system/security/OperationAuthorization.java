package br.com.system.security;

import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;

import java.util.Objects;

/** Authorization rules for destructive operations that must also hold at the service boundary. */
public final class OperationAuthorization {
    private OperationAuthorization() { }

    public static void requireOwnerOrAdmin() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication == null || authentication.getAuthorities().stream().noneMatch(authority ->
                "ROLE_OWNER".equals(authority.getAuthority())
                        || "ROLE_ADMIN".equals(authority.getAuthority()))) {
            throw new AccessDeniedException("Only company owners and administrators can perform this operation!");
        }
    }

    public static void requireOwnerAdminOrOwnDraft(Long creatorUserId) {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication == null) {
            throw new AccessDeniedException("Authentication is required for this operation!");
        }
        if (authentication.getAuthorities().stream().anyMatch(authority ->
                "ROLE_OWNER".equals(authority.getAuthority())
                        || "ROLE_ADMIN".equals(authority.getAuthority()))) {
            return;
        }
        if (authentication.getAuthorities().stream().anyMatch(authority ->
                "ROLE_OPERATOR".equals(authority.getAuthority()))
                && authentication.getPrincipal() instanceof TenantPrincipal principal
                && Objects.equals(principal.getUserId(), creatorUserId)) {
            return;
        }
        throw new AccessDeniedException("Operators can perform this operation only on their own pending sales!");
    }

    public static void requireOperatorOwns(Long creatorUserId) {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication == null || !(authentication.getPrincipal() instanceof TenantPrincipal principal)
                || !authentication.getAuthorities().stream().anyMatch(authority ->
                "ROLE_OPERATOR".equals(authority.getAuthority()))
                || !Objects.equals(principal.getUserId(), creatorUserId)) {
            throw new AccessDeniedException("Operators can manage only their own alert rules!");
        }
    }
}
