package org.ticketbox.identity.account.application;

import lombok.RequiredArgsConstructor;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.ticketbox.identity.account.application.dto.UserResponse;
import org.ticketbox.identity.account.application.port.AccountDirectory;
import org.ticketbox.identity.account.application.port.UserRepository;
import org.ticketbox.identity.account.domain.User;
import org.ticketbox.identity.application.error.AppException;
import org.ticketbox.identity.application.error.ErrorCode;

import java.util.UUID;
import java.util.Set;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class AdminUserService {
    private static final Set<User.Role> INTERNAL = Set.of(User.Role.ADMIN, User.Role.STAFF);

    private final UserRepository userRepository;
    private final org.ticketbox.identity.account.application.port.AccountAccessAudit audit;
    private final AccountDirectory directory;

    static final int MAX_QUERY_LENGTH = 100;

    public Page<UserResponse> listUsers(Pageable pageable) {
        return withMemberships(userRepository.findByRoleIn(INTERNAL, pageable));
    }

    /**
     * Directory search. Without filters this is the internal staff list. {@code role} selects one role of any kind,
     * and a search text {@code q} (name, email or phone) without a role looks across every role so that an admin can
     * find a buyer. Results are ordered by sign-up time.
     */
    public Page<UserResponse> listUsers(String q, User.Role role, Boolean active, Pageable pageable) {
        String text = q == null ? "" : q.strip();
        if (text.length() > MAX_QUERY_LENGTH) {
            throw new AppException(ErrorCode.INVALID_REQUEST, "error.invalid-request");
        }
        if (text.isEmpty() && role == null && active == null) {
            return listUsers(pageable);
        }
        var roles = (role != null ? java.util.EnumSet.of(role)
                : text.isEmpty() ? java.util.EnumSet.copyOf(INTERNAL) : java.util.EnumSet.allOf(User.Role.class))
                .stream().map(User.Role::name).toList();
        String pattern = text.isEmpty() ? null : "%" + text.toLowerCase(java.util.Locale.ROOT)
                .replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%";
        var page = org.springframework.data.domain.PageRequest.of(pageable.getPageNumber(),
                Math.min(pageable.getPageSize(), 100));
        return withMemberships(userRepository.search(roles, pattern, active, page));
    }

    private Page<UserResponse> withMemberships(Page<User> users) {
        var memberships = directory.memberships(users.getContent().stream().map(User::getId).toList());
        return users.map(user -> UserResponse.fromEntity(user, memberships.get(user.getId())));
    }

    /** Read-only detail of any account, so an order's buyer can be shown. */
    public UserResponse getUserDetail(UUID id) {
        User user =
                userRepository
                        .findById(id)
                        .orElseThrow(
                                () ->
                                        new AppException(
                                                ErrorCode.RESOURCE_NOT_FOUND,
                                                "error.user.not-found"));
        return UserResponse.fromEntity(user);
    }

    @Transactional
    public UserResponse updateUserRole(UUID actor, UUID id, User.Role role) {
        if (!INTERNAL.contains(role)) {
            throw new AppException(ErrorCode.INVALID_REQUEST, "error.invalid-request");
        }
        User user =
                userRepository
                        .findByIdForUpdate(id).filter(account -> INTERNAL.contains(account.getRole()))
                        .orElseThrow(
                                () ->
                                        new AppException(
                                                ErrorCode.RESOURCE_NOT_FOUND,
                                                "error.user.not-found"));
        if (user.getRole() != role) {
            user.changeRole(role);
            audit.record(actor, id, "ROLE_CHANGED", role.name());
        }
        return UserResponse.fromEntity(userRepository.save(user));
    }

    @Transactional
    public UserResponse updateUserStatus(UUID actor, UUID id, boolean isActive) {
        User user =
                userRepository
                        .findByIdForUpdate(id).filter(account -> INTERNAL.contains(account.getRole()))
                        .orElseThrow(
                                () ->
                                        new AppException(
                                                ErrorCode.RESOURCE_NOT_FOUND,
                                                "error.user.not-found"));
        if (user.isActive() != isActive) {
            user.changeActivity(isActive);
            audit.record(actor, id, "STATUS_CHANGED", Boolean.toString(isActive));
        }
        return UserResponse.fromEntity(userRepository.save(user));
    }
}
