package org.ticketbox.identity.account.application.dto;

import com.fasterxml.jackson.annotation.JsonInclude;

import org.ticketbox.identity.account.application.port.AccountDirectory;
import org.ticketbox.identity.account.domain.User;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * An account. {@code organizations} (at most five) and {@code organizationCount} are filled only in the admin
 * directory list; {@code lastSignInAt} is empty until the account signs in.
 */
public record UserResponse(
        UUID id, String email, String phone, String fullName, User.Role role, boolean isActive,
        @JsonInclude(JsonInclude.Include.NON_NULL) Instant lastSignInAt,
        @JsonInclude(JsonInclude.Include.NON_NULL) List<AccountDirectory.OrganizationRef> organizations,
        @JsonInclude(JsonInclude.Include.NON_NULL) Integer organizationCount) {
    public static UserResponse fromEntity(User user) {
        return new UserResponse(
                user.getId(),
                user.getEmail(),
                user.getPhone(),
                user.getFullName(),
                user.getRole(),
                user.isActive(),
                user.getLastSignInAt(),
                null,
                null);
    }

    public static UserResponse fromEntity(User user, AccountDirectory.Memberships memberships) {
        var base = fromEntity(user);
        var found = memberships == null ? new AccountDirectory.Memberships(List.of(), 0) : memberships;
        return new UserResponse(base.id(), base.email(), base.phone(), base.fullName(), base.role(), base.isActive(),
                base.lastSignInAt(), found.organizations(), found.count());
    }
}
