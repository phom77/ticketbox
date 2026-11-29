package org.ticketbox.ticketing.reporting.infrastructure.persistence;

import org.springframework.jdbc.core.RowCallbackHandler;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;
import org.ticketbox.ticketing.reporting.application.port.InsightsStore;

import java.time.OffsetDateTime;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Repository
public class JdbcInsightsStore implements InsightsStore {
    private final NamedParameterJdbcTemplate jdbc;

    public JdbcInsightsStore(NamedParameterJdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public Map<UUID, Long> held(Collection<UUID> ids, OffsetDateTime now) {
        Map<UUID, Long> result = new HashMap<>();
        if (ids.isEmpty()) {
            return result;
        }
        jdbc.query("""
                SELECT c.id,
                       COALESCE(
                         (SELECT SUM(CASE WHEN g.kind = 'GA' THEN g.held
                                          ELSE (SELECT count(*) FROM performance_seats s
                                                 WHERE s.performance_id = g.performance_id AND s.group_id = g.id
                                                   AND s.status = 'HELD') END)
                            FROM performance_groups g WHERE g.performance_id = c.id),
                         (SELECT SUM(h.quantity) FROM ticket_holds h
                           WHERE h.concert_id = c.id AND h.expires_at > :now), 0) AS held
                  FROM concerts c WHERE c.id IN (:ids)
                """, new MapSqlParameterSource("ids", ids).addValue("now", now),
                (RowCallbackHandler) r -> result.put(r.getObject("id", UUID.class), r.getLong("held")));
        return result;
    }

    @Override
    public Map<UUID, Long> netTicketsSince(Collection<UUID> ids, OffsetDateTime since) {
        Map<UUID, Long> result = new HashMap<>();
        if (ids.isEmpty()) {
            return result;
        }
        jdbc.query("""
                SELECT performance_id, SUM(CASE kind WHEN 'SALE' THEN quantity ELSE -quantity END) AS net
                  FROM sales_ledger WHERE performance_id IN (:ids) AND occurred_at >= :since
                 GROUP BY performance_id
                """, new MapSqlParameterSource("ids", ids).addValue("since", since),
                (RowCallbackHandler) r -> result.put(r.getObject("performance_id", UUID.class), r.getLong("net")));
        return result;
    }

    @Override
    public List<ProviderHealth> paymentHealth(OffsetDateTime from, OffsetDateTime to) {
        return jdbc.query("""
                WITH latest AS (
                    SELECT DISTINCT ON (i.order_id) i.order_id, i.provider, i.state
                      FROM ticketing_payment_intents i
                     WHERE i.created_at >= :from AND i.created_at < :to
                     ORDER BY i.order_id, i.created_at DESC, i.intent_id
                ), classified AS (
                    SELECT l.provider, o.total_amount AS amount,
                           CASE
                             WHEN o.status IN ('PAID', 'REFUNDED') THEN 'SUCCEEDED'
                             WHEN l.state IN ('UNKNOWN', 'REVIEW_REQUIRED', 'RECONCILIATION_REQUIRED') THEN 'UNKNOWN'
                             WHEN o.status = 'PAYMENT_FAILED' THEN 'FAILED'
                             WHEN o.status = 'EXPIRED' THEN 'ABANDONED'
                             ELSE 'PENDING'
                           END AS outcome
                      FROM latest l JOIN orders o ON o.id = l.order_id
                )
                SELECT provider,
                       count(*) AS initiated, COALESCE(SUM(amount), 0) AS initiated_amount,
                       count(*) FILTER (WHERE outcome = 'SUCCEEDED') AS succeeded,
                       COALESCE(SUM(amount) FILTER (WHERE outcome = 'SUCCEEDED'), 0) AS succeeded_amount,
                       count(*) FILTER (WHERE outcome = 'FAILED') AS failed,
                       COALESCE(SUM(amount) FILTER (WHERE outcome = 'FAILED'), 0) AS failed_amount,
                       count(*) FILTER (WHERE outcome = 'UNKNOWN') AS unknown,
                       COALESCE(SUM(amount) FILTER (WHERE outcome = 'UNKNOWN'), 0) AS unknown_amount,
                       count(*) FILTER (WHERE outcome = 'ABANDONED') AS abandoned,
                       COALESCE(SUM(amount) FILTER (WHERE outcome = 'ABANDONED'), 0) AS abandoned_amount
                  FROM classified GROUP BY provider ORDER BY provider
                """, new MapSqlParameterSource("from", from).addValue("to", to),
                (r, n) -> new ProviderHealth(r.getString("provider"), r.getLong("initiated"),
                        r.getLong("initiated_amount"), r.getLong("succeeded"), r.getLong("succeeded_amount"),
                        r.getLong("failed"), r.getLong("failed_amount"), r.getLong("unknown"),
                        r.getLong("unknown_amount"), r.getLong("abandoned"), r.getLong("abandoned_amount")));
    }

    @Override
    public List<OrganizationActivity> organizationActivity(OffsetDateTime now, OffsetDateTime since) {
        return jdbc.query("""
                WITH live AS (
                    SELECT c.organization_id, count(DISTINCT COALESCE(ps.event_id, c.id)) AS events
                      FROM concerts c LEFT JOIN performance_sales ps ON ps.id = c.id
                     WHERE c.organization_id IS NOT NULL AND c.status IN ('ON_SALE', 'SOLD_OUT')
                       AND NOT COALESCE(c.sales_suspended, false) AND COALESCE(ps.ends_at, c.event_date) > :now
                     GROUP BY c.organization_id
                ), sales AS (
                    SELECT l.organization_id,
                           count(DISTINCT l.order_id) FILTER (WHERE l.kind = 'SALE') AS orders,
                           COALESCE(SUM(l.amount) FILTER (WHERE l.kind = 'SALE'), 0)
                             - COALESCE(SUM(l.amount) FILTER (WHERE l.kind = 'REFUND'), 0) AS net
                      FROM sales_ledger l
                     WHERE l.organization_id IS NOT NULL AND l.occurred_at >= :since AND l.occurred_at < :now
                     GROUP BY l.organization_id
                )
                SELECT COALESCE(live.organization_id, sales.organization_id) AS organization_id,
                       COALESCE(live.events, 0) AS events, COALESCE(sales.orders, 0) AS orders,
                       COALESCE(sales.net, 0) AS net
                  FROM live FULL OUTER JOIN sales ON sales.organization_id = live.organization_id
                 ORDER BY net DESC, organization_id
                """, new MapSqlParameterSource("now", now).addValue("since", since),
                (r, n) -> new OrganizationActivity(r.getObject("organization_id", UUID.class), r.getLong("events"),
                        r.getLong("orders"), r.getLong("net")));
    }
}
