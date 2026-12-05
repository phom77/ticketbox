package org.ticketbox.identity.account.application.port;

import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/** Organization memberships of the accounts on one admin directory page. */
public interface AccountDirectory {
    int MAX_ORGANIZATIONS = 5;

    record OrganizationRef(UUID id, String name, String role) {}

    record Memberships(List<OrganizationRef> organizations, int count) {}

    /** One query for all accounts; accounts without memberships are absent from the result. */
    Map<UUID, Memberships> memberships(Collection<UUID> accountIds);
}
