package org.ticketbox.identity.organization.application.port;

import org.ticketbox.identity.organization.domain.OrganizationGrant;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

public interface OrganizationStore {
    record Organization(UUID id, String name, UUID initialManagerId) {}

    /** Directory row for admins: member count and status (ACTIVE when at least one member account is active). */
    record OrganizationSummary(UUID id, String name, UUID initialManagerId, int memberCount, String status,
                               Instant createdAt) {}

    record Membership(UUID id, String name, Set<OrganizationGrant> grants, boolean support) {
        public Membership(UUID id, String name, Set<OrganizationGrant> grants) {
            this(id, name, grants, false);
        }
    }

    record Member(UUID accountId, Set<OrganizationGrant> grants, boolean active, String email, String fullName, String role) {}

    record Invitation(UUID organizationId, UUID accountId, Set<OrganizationGrant> grants,
                      Instant expiresAt, boolean consumed) {}

    boolean insert(Organization organization);

    Optional<Organization> findByName(String name);

    Optional<String> displayName(UUID id);

    List<Organization> organizations();

    List<OrganizationSummary> summaries();

    boolean lock(UUID organizationId);

    List<Membership> memberships(UUID accountId);

    List<Member> members(UUID organizationId);

    Set<OrganizationGrant> grants(UUID organizationId, UUID accountId);

    /** A member's grants with the organization's reporting timezone, read in one query. Null timezone when unknown. */
    record MemberAccess(Set<OrganizationGrant> grants, String reportingTimezone) {}

    /** Reporting timezone (default applied) of an existing organization; empty when it does not exist. */
    Optional<String> reportingTimezone(UUID organizationId);

    MemberAccess memberAccess(UUID organizationId, UUID accountId);

    void saveGrants(UUID organizationId, UUID accountId, Set<OrganizationGrant> grants);

    void invalidateInvitations(UUID organizationId, UUID accountId);

    void saveInvitation(String codeHash, Invitation invitation);

    Optional<Invitation> findInvitation(String codeHash);

    void consumeInvitation(String codeHash);

    void auditFields(UUID organizationId, UUID actorId, String action, java.util.Collection<String> fields);

    void audit(UUID organizationId, UUID actorId, UUID targetId, String action,
               Set<OrganizationGrant> grants);
}
