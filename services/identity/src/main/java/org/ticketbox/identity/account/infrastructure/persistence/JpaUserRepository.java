package org.ticketbox.identity.account.infrastructure.persistence;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.ticketbox.identity.account.domain.User;

import java.util.Optional;
import java.util.UUID;

public interface JpaUserRepository
        extends org.ticketbox.identity.account.application.port.UserRepository,
                JpaRepository<User, UUID> {
    String SEARCH_FILTER = """
            FROM users u
            WHERE u.role IN (:roles)
              AND (CAST(:pattern AS text) IS NULL OR lower(u.email) LIKE :pattern OR lower(u.full_name) LIKE :pattern
                   OR lower(COALESCE(u.phone, '')) LIKE :pattern)
              AND (CAST(:active AS boolean) IS NULL OR u.is_active = :active)
            """;

    @Override
    @Query(value = "SELECT u.* " + SEARCH_FILTER + " ORDER BY u.created_at, u.id",
            countQuery = "SELECT count(*) " + SEARCH_FILTER, nativeQuery = true)
    org.springframework.data.domain.Page<User> search(@org.springframework.data.repository.query.Param("roles") java.util.Collection<String> roles,
            @org.springframework.data.repository.query.Param("pattern") String pattern,
            @org.springframework.data.repository.query.Param("active") Boolean active,
            org.springframework.data.domain.Pageable pageable);

    Optional<User> findByEmail(String email);

    @Override
    @Query(value = "SELECT * FROM users WHERE lower(email)=lower(:email) ORDER BY id LIMIT 2", nativeQuery = true)
    java.util.List<User> findTop2ByEmailIgnoreCase(String email);

    boolean existsByEmail(String email);

    @Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
    @Query("select u from User u where u.id = :id")
    Optional<User> findByIdForUpdate(UUID id);
}
