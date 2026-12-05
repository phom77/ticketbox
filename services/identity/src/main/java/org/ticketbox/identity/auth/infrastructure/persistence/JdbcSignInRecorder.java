package org.ticketbox.identity.auth.infrastructure.persistence;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;
import org.ticketbox.identity.auth.application.port.SignInRecorder;

import java.util.UUID;

@Repository
class JdbcSignInRecorder implements SignInRecorder {
    private final JdbcTemplate jdbc;

    JdbcSignInRecorder(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /**
     * The login holds no transaction, so this takes the only connection it needs. A short lock timeout keeps a
     * locked account row from delaying the login; the caller treats any failure as non-fatal.
     */
    @Override
    @Transactional
    public void record(UUID accountId) {
        jdbc.execute("SET LOCAL lock_timeout = '500ms'");
        jdbc.update("UPDATE users SET last_sign_in_at = now() WHERE id = ?", accountId);
    }
}
