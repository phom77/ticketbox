package org.ticketbox.identity.account.application;

import lombok.RequiredArgsConstructor;

import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.ticketbox.identity.account.application.port.UserRepository;

import java.util.List;
import java.util.UUID;

/** Replaces the publicly documented password of the accounts created by the demo seed. */
@Service
@RequiredArgsConstructor
public class DemoAccountPasswords {
    /** Fixed ids from migration V2__demo_seed. */
    private static final List<UUID> SEEDED_ACCOUNTS = List.of(
            UUID.fromString("00000000-0000-0000-0000-000000000001"),
            UUID.fromString("00000000-0000-0000-0000-000000000002"),
            UUID.fromString("00000000-0000-0000-0000-000000000003"),
            UUID.fromString("00000000-0000-0000-0000-000000000004"),
            UUID.fromString("00000000-0000-0000-0000-000000000010"),
            UUID.fromString("00000000-0000-0000-0000-000000000011"),
            UUID.fromString("00000000-0000-0000-0000-000000000012"),
            UUID.fromString("00000000-0000-0000-0000-000000000013"));

    private final UserRepository users;
    private final PasswordEncoder passwords;

    /** Safe to repeat and to run from several replicas: an account that already matches is left alone. */
    @Transactional
    public void replace(String password) {
        for (UUID id : SEEDED_ACCOUNTS) {
            users.findByIdForUpdate(id)
                    .filter(user -> !passwords.matches(password, user.getPasswordHash()))
                    .ifPresent(user -> {
                        user.setPasswordHash(passwords.encode(password));
                        users.save(user);
                    });
        }
    }
}
