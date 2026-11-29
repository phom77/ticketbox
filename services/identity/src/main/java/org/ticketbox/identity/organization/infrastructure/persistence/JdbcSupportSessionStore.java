package org.ticketbox.identity.organization.infrastructure.persistence;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;
import org.ticketbox.identity.organization.application.port.SupportSessionStore;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

@Repository
class JdbcSupportSessionStore implements SupportSessionStore {
    private static final Logger log = LoggerFactory.getLogger(JdbcSupportSessionStore.class);
    private static final int SESSION_IDLE_MINUTES = 30;
    private static final int WRITE_THROTTLE_MINUTES = 5;

    private final JdbcTemplate jdbc;
    private final TransactionTemplate isolated;

    JdbcSupportSessionStore(JdbcTemplate jdbc, PlatformTransactionManager transactions) {
        this.jdbc = jdbc;
        this.isolated = new TransactionTemplate(transactions);
        this.isolated.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
    }

    @Override
    public void touch(UUID adminId, UUID organizationId) {
        try {
            isolated.executeWithoutResult(status -> upsert(adminId, organizationId));
        } catch (RuntimeException e) {
            log.warn("Support session was not recorded for organization {}", organizationId, e);
        }
    }

    private void upsert(UUID adminId, UUID organizationId) {
        // Fast path without a lock: a session written within the throttle window needs no write.
        boolean fresh = Boolean.TRUE.equals(jdbc.queryForObject("""
                SELECT EXISTS (SELECT 1 FROM organization_support_sessions
                               WHERE admin_id = ? AND organization_id = ?
                                 AND last_seen_at > now() - make_interval(mins => ?))
                """, Boolean.class, adminId, organizationId, WRITE_THROTTLE_MINUTES));
        if (fresh) return;
        // Serializes concurrent first checks of one admin and organization so they start a single session.
        jdbc.query("SELECT pg_advisory_xact_lock(hashtextextended(?, 0))", rs -> { },
                "support-session:" + adminId + ":" + organizationId);
        // Extends the latest session only when it is idle-valid and the last write is older than the throttle.
        int extended = jdbc.update("""
                UPDATE organization_support_sessions SET last_seen_at = now()
                WHERE id = (SELECT id FROM organization_support_sessions
                            WHERE admin_id = ? AND organization_id = ?
                            ORDER BY last_seen_at DESC LIMIT 1)
                  AND last_seen_at > now() - make_interval(mins => ?)
                  AND last_seen_at <= now() - make_interval(mins => ?)
                """, adminId, organizationId, SESSION_IDLE_MINUTES, WRITE_THROTTLE_MINUTES);
        if (extended > 0) return;
        boolean recent = Boolean.TRUE.equals(jdbc.queryForObject("""
                SELECT EXISTS (SELECT 1 FROM organization_support_sessions
                               WHERE admin_id = ? AND organization_id = ?
                                 AND last_seen_at > now() - make_interval(mins => ?))
                """, Boolean.class, adminId, organizationId, SESSION_IDLE_MINUTES));
        if (recent) return;
        jdbc.update("""
                INSERT INTO organization_support_sessions (id, organization_id, admin_id)
                VALUES (?, ?, ?)
                """, UUID.randomUUID(), organizationId, adminId);
    }

    @Override
    public List<SupportSession> list(UUID organizationId, int page, int size) {
        return jdbc.query("""
                SELECT s.id, s.admin_id, u.full_name, u.email, s.started_at, s.last_seen_at
                FROM organization_support_sessions s JOIN users u ON u.id = s.admin_id
                WHERE s.organization_id = ?
                ORDER BY s.last_seen_at DESC, s.id LIMIT ? OFFSET ?
                """, (rs, row) -> new SupportSession(rs.getObject("id", UUID.class),
                rs.getObject("admin_id", UUID.class), rs.getString("full_name"), rs.getString("email"),
                rs.getObject("started_at", OffsetDateTime.class).toInstant(),
                rs.getObject("last_seen_at", OffsetDateTime.class).toInstant()),
                organizationId, size, (long) page * size);
    }
}
