package org.ticketbox.identity.account.infrastructure.persistence;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import org.ticketbox.identity.account.application.port.AccountDirectory;

import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Repository
class JdbcAccountDirectory implements AccountDirectory {
    private final JdbcTemplate jdbc;

    JdbcAccountDirectory(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public Map<UUID, Memberships> memberships(Collection<UUID> accountIds) {
        if (accountIds.isEmpty()) return Map.of();
        String marks = String.join(",", accountIds.stream().map(id -> "?").toList());
        var args = new ArrayList<Object>(accountIds);
        args.add(MAX_ORGANIZATIONS);
        Map<UUID, List<OrganizationRef>> found = new HashMap<>();
        Map<UUID, Integer> totals = new HashMap<>();
        jdbc.query("""
                SELECT account_id, id, name, role, total FROM (
                    SELECT m.account_id, o.id, o.name,
                           CASE WHEN 'MEMBERS' = ANY(m.grants) THEN 'MANAGER'
                                WHEN m.grants = ARRAY['ADMISSION'] THEN 'STAFF' ELSE 'MEMBER' END AS role,
                           row_number() OVER (PARTITION BY m.account_id ORDER BY o.name, o.id) AS position,
                           count(*) OVER (PARTITION BY m.account_id) AS total
                      FROM organization_members m JOIN organizations o ON o.id = m.organization_id
                     WHERE m.account_id IN (""" + marks + """
                )) ranked WHERE position <= ? ORDER BY account_id, position
                """, rs -> {
            UUID account = rs.getObject("account_id", UUID.class);
            found.computeIfAbsent(account, k -> new ArrayList<>()).add(new OrganizationRef(
                    rs.getObject("id", UUID.class), rs.getString("name"), rs.getString("role")));
            totals.put(account, rs.getInt("total"));
        }, args.toArray());
        Map<UUID, Memberships> result = new HashMap<>();
        found.forEach((account, list) -> result.put(account, new Memberships(list, totals.get(account))));
        return result;
    }
}
