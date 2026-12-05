package org.ticketbox.identity.auth.infrastructure.persistence;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.ticketbox.identity.auth.application.port.SignInRecorder;

import java.util.UUID;

@Repository
class JdbcSignInRecorder implements SignInRecorder {
    private final JdbcTemplate jdbc;

    JdbcSignInRecorder(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /** Own transaction: the login runs read-only, and a failed write must not touch its outcome. */
    @Override
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void record(UUID accountId) {
        jdbc.update("UPDATE users SET last_sign_in_at = now() WHERE id = ?", accountId);
    }
}
