package org.ticketbox.identity.organization.application;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.ticketbox.identity.account.application.port.UserRepository;
import org.ticketbox.identity.account.domain.User;
import org.ticketbox.identity.application.error.AppException;
import org.ticketbox.identity.application.error.ErrorCode;
import org.ticketbox.identity.organization.application.port.OrganizationStore;
import org.ticketbox.identity.organization.application.port.OrganizationStore.Invitation;
import org.ticketbox.identity.organization.application.port.OrganizationStore.Member;
import org.ticketbox.identity.organization.application.port.OrganizationStore.Membership;
import org.ticketbox.identity.organization.application.port.OrganizationStore.Organization;
import org.ticketbox.identity.organization.application.port.SupportSessionStore;
import org.ticketbox.identity.organization.application.port.SupportSessionStore.SupportSession;
import org.ticketbox.identity.organization.domain.OrganizationGrant;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Duration;
import java.time.Instant;
import java.util.Comparator;
import java.util.HexFormat;
import java.util.List;
import java.util.Set;
import java.util.UUID;

@Service
@Transactional(readOnly = true)
public class OrganizationService {
    private static final Set<OrganizationGrant> INITIAL_GRANTS =
            Set.of(OrganizationGrant.MEMBERS, OrganizationGrant.EVENTS, OrganizationGrant.FINANCE);

    private final OrganizationStore store;
    private static final Set<OrganizationGrant> SUPPORT_GRANTS = Set.copyOf(java.util.EnumSet.allOf(OrganizationGrant.class));

    private final UserRepository accounts;
    private final SupportSessionStore supportSessions;

    public OrganizationService(OrganizationStore store, UserRepository accounts, SupportSessionStore supportSessions) {
        this.store = store;
        this.accounts = accounts;
        this.supportSessions = supportSessions;
    }

    @Transactional
    public UUID approve(UUID actor, String name, UUID manager) {
        String normalizedName = name.strip();
        requireActiveAccount(manager);
        Organization organization = new Organization(UUID.randomUUID(), normalizedName, manager);
        if (!store.insert(organization)) {
            Organization existing = store.findByName(normalizedName).orElseThrow();
            if (!existing.initialManagerId().equals(manager)) {
                throw conflict();
            }
            return existing.id();
        }
        store.saveGrants(organization.id(), manager, INITIAL_GRANTS);
        store.audit(organization.id(), actor, manager, "APPROVED", INITIAL_GRANTS);
        return organization.id();
    }

    @Transactional
    public void recover(UUID actor, UUID organization, UUID manager) {
        if (!store.lock(organization)) {
            throw notFound();
        }
        if (store.members(organization).stream().anyMatch(this::activeManager)) {
            throw conflict();
        }
        requireActiveAccount(manager);
        store.saveGrants(organization, manager, INITIAL_GRANTS);
        store.setMembershipActive(organization, manager, true);
        store.invalidateInvitations(organization, manager);
        store.audit(organization, actor, manager, "MANAGER_RECOVERED", INITIAL_GRANTS);
    }

    @Transactional
    public void recoverByEmail(UUID actor, UUID organization, String email) {
        var matches = accounts.findTop2ByEmailIgnoreCase(email.strip());
        if (matches.size() != 1) throw notFound();
        recover(actor, organization, matches.getFirst().getId());
    }

    public List<Membership> memberships(UUID actor) {
        return store.memberships(actor);
    }

    public List<Membership> memberships(User actor) {
        var memberships = memberships(actor.getId());
        if (actor.getRole() == User.Role.ADMIN) {
            var own = memberships.stream().map(Membership::id).collect(java.util.stream.Collectors.toSet());
            return java.util.stream.Stream.concat(memberships.stream(), store.organizations().stream()
                            .filter(org -> !own.contains(org.id()))
                            .map(org -> new Membership(org.id(), org.name(), SUPPORT_GRANTS, true)))
                    .sorted(Comparator.comparing(Membership::name, String.CASE_INSENSITIVE_ORDER)
                            .thenComparing(Membership::id))
                    .toList();
        }
        if (actor.getRole() != User.Role.STAFF) return memberships;
        return memberships.stream().filter(member -> member.grants().contains(OrganizationGrant.ADMISSION))
                .map(member -> new Membership(member.id(), member.name(), Set.of(OrganizationGrant.ADMISSION))).toList();
    }

    public List<Organization> organizations() {
        return store.organizations();
    }

    public List<OrganizationStore.OrganizationSummary> summaries() {
        return store.summaries();
    }

    public java.util.Optional<String> displayName(UUID id) {
        return store.displayName(id);
    }

    public List<Member> members(UUID actor, UUID organization) {
        requireManager(actor, organization);
        return store.members(organization);
    }

    public List<AdmissionStaff> admissionStaff(UUID actor, UUID organization) {
        if (!access(actor, organization).contains(OrganizationGrant.EVENTS)) {
            throw forbidden();
        }
        return store.members(organization).stream()
                .filter(member -> member.active() && member.membershipActive() && User.Role.STAFF.name().equals(member.role())
                        && member.grants().contains(OrganizationGrant.ADMISSION))
                .map(member -> new AdmissionStaff(member.accountId(), member.email(), member.fullName()))
                .sorted(Comparator.comparing(AdmissionStaff::fullName, String.CASE_INSENSITIVE_ORDER)
                        .thenComparing(AdmissionStaff::email))
                .toList();
    }

    public record AdmissionStaff(UUID accountId, String email, String fullName) {}

    public List<Member> platformMembers(UUID organization) {
        if (store.displayName(organization).isEmpty()) throw notFound();
        return store.members(organization);
    }

    @Transactional
    public void setMemberActivity(UUID actor, UUID organization, UUID member, boolean active) {
        if (!store.lock(organization) || store.grants(organization, member).isEmpty()) throw notFound();
        var account = accounts.findByIdForUpdate(member).filter(user -> user.getRole() == User.Role.ORGANIZER)
                .orElseThrow(this::notFound);
        if (account.isActive() != active) {
            account.changeActivity(active);
            store.audit(organization, actor, member, active ? "MEMBER_UNLOCKED" : "MEMBER_LOCKED",
                    store.grants(organization, member));
        }
    }

    /**
     * Deactivates or reactivates a membership in this organization only, by a member holding MEMBERS (or a platform
     * admin acting as support). The account and its other memberships are untouched. Refuses deactivating oneself
     * and the last active member who can manage members; the organization row lock serializes those checks.
     */
    @Transactional
    public void setMemberActivityByManager(UUID actor, UUID organization, UUID member, boolean active) {
        lockAndRequireManager(actor, organization);
        var grants = store.grants(organization, member);
        if (grants.isEmpty()) throw notFound();
        accounts.findById(member).filter(user -> user.getRole() != User.Role.ADMIN).orElseThrow(this::notFound);
        if (!active) {
            if (actor.equals(member)) {
                throw new AppException(ErrorCode.SELF_DEACTIVATION, "error.member.self-deactivation");
            }
            if (grants.contains(OrganizationGrant.MEMBERS) && store.members(organization).stream()
                    .noneMatch(other -> !member.equals(other.accountId()) && activeManager(other))) {
                throw new AppException(ErrorCode.LAST_MANAGER, "error.member.last-manager");
            }
        }
        if (store.setMembershipActive(organization, member, active)) {
            store.audit(organization, actor, member,
                    auditAction(actor, organization, active ? "MEMBERSHIP_REACTIVATED" : "MEMBERSHIP_DEACTIVATED"), grants);
        }
    }

    public List<SupportSession> supportSessions(UUID organization, int page, int size) {
        if (store.displayName(organization).isEmpty()) throw notFound();
        return supportSessions.list(organization, Math.max(page, 0), Math.min(Math.max(size, 1), 100));
    }

    public Set<OrganizationGrant> access(UUID actor, UUID organization) {
        Set<OrganizationGrant> grants = effectiveGrants(actor, organization);
        if (grants.isEmpty()) throw forbidden();
        return grants;
    }

    /**
     * Member grants, or every grant for a platform admin acting as support, or empty. Records no support session:
     * callers may hold the organization row lock, which the session's FK would wait on.
     */
    public Set<OrganizationGrant> effectiveGrants(UUID actor, UUID organization) {
        Set<OrganizationGrant> grants = store.activeGrants(organization, actor);
        if (!grants.isEmpty()) return grants;
        return isSupportActor(actor, organization) ? SUPPORT_GRANTS : Set.of();
    }

    /** The audit action for an organization action, prefixed with {@code SUPPORT_} when taken under support access. */
    public String auditAction(UUID actor, UUID organization, String action) {
        return isSupportActor(actor, organization) ? "SUPPORT_" + action : action;
    }

    /** A platform admin who is not a member of an existing (approved) organization acts as support. */
    private boolean isSupportActor(UUID actor, UUID organization) {
        return store.displayName(organization).isPresent() && store.grants(organization, actor).isEmpty()
                && accounts.findById(actor).filter(User::isActive)
                        .filter(user -> user.getRole() == User.Role.ADMIN).isPresent();
    }

    /** Grants, the organization's reporting timezone (null when unknown) and whether they come from support access. */
    public record ScopedAccess(Set<OrganizationGrant> grants, String reportingTimezone, boolean support) {}

    /**
     * Runs outside a transaction so the support session write (its own transaction) never holds a second pooled
     * connection while this check holds one; concurrent checks could otherwise exhaust the pool.
     */
    @Transactional(propagation = org.springframework.transaction.annotation.Propagation.NOT_SUPPORTED)
    public ScopedAccess scopedAccess(User actor, UUID organization) {
        var access = store.memberAccess(organization, actor.getId());
        if (access.grants().isEmpty()) {
            if (actor.getRole() != User.Role.ADMIN || !actor.isActive()) throw forbidden();
            var timezone = store.reportingTimezone(organization).orElseThrow(this::forbidden);
            supportSessions.touch(actor.getId(), organization);
            return new ScopedAccess(SUPPORT_GRANTS, timezone, true);
        }
        if (actor.getRole() != User.Role.STAFF) return new ScopedAccess(access.grants(), access.reportingTimezone(), false);
        if (!access.grants().contains(OrganizationGrant.ADMISSION)) throw forbidden();
        return new ScopedAccess(Set.of(OrganizationGrant.ADMISSION), access.reportingTimezone(), false);
    }

    public Set<OrganizationGrant> access(User actor, UUID organization) {
        var grants = access(actor.getId(), organization);
        if (actor.getRole() != User.Role.STAFF) return grants;
        if (!grants.contains(OrganizationGrant.ADMISSION)) throw forbidden();
        return Set.of(OrganizationGrant.ADMISSION);
    }

    @Transactional
    public InviteCode invite(UUID actor, UUID organization, UUID target, Set<OrganizationGrant> grants) {
        lockAndRequireManager(actor, organization);
        requireInvitationTarget(target, grants);
        if (!store.grants(organization, target).isEmpty()) {
            throw conflict();
        }
        String code = UUID.randomUUID().toString();
        Instant expiresAt = Instant.now().plus(Duration.ofHours(24));
        store.invalidateInvitations(organization, target);
        store.saveInvitation(hash(code), new Invitation(organization, target, grants, expiresAt, false));
        store.audit(organization, actor, target, auditAction(actor, organization, "INVITED"), grants);
        return new InviteCode(code, expiresAt);
    }

    @Transactional
    public UUID accept(UUID actor, String code) {
        String codeHash = hash(code);
        Invitation beforeLock = store.findInvitation(codeHash).orElseThrow(this::notFound);
        if (!beforeLock.accountId().equals(actor) || !store.lock(beforeLock.organizationId())) {
            throw notFound();
        }
        Invitation invitation = store.findInvitation(codeHash).orElseThrow(this::notFound);
        if (!invitation.expiresAt().isAfter(Instant.now())) {
            throw notFound();
        }
        UUID organization = invitation.organizationId();
        requireInvitationTarget(actor, invitation.grants());
        if (invitation.consumed()) {
            access(actor, organization);
            return organization;
        }
        if (!store.grants(organization, actor).isEmpty()) {
            throw conflict();
        }
        store.saveGrants(organization, actor, invitation.grants());
        store.consumeInvitation(codeHash);
        store.audit(organization, actor, actor, "INVITATION_ACCEPTED", invitation.grants());
        return organization;
    }

    @Transactional
    public void updateMember(UUID actor, UUID organization, UUID target, Set<OrganizationGrant> grants) {
        lockAndRequireManager(actor, organization);
        String action = auditAction(actor, organization, "GRANTS_UPDATED");
        Set<OrganizationGrant> previous = store.grants(organization, target);
        if (previous.isEmpty()) {
            throw notFound();
        }
        if (!grants.isEmpty()) requireInvitationTarget(target, grants);
        if (previous.equals(grants)) {
            return;
        }
        if (previous.contains(OrganizationGrant.MEMBERS) && !grants.contains(OrganizationGrant.MEMBERS)
                && store.members(organization).stream()
                        .noneMatch(member -> !target.equals(member.accountId()) && activeManager(member))) {
            throw conflict();
        }
        store.saveGrants(organization, target, grants);
        store.invalidateInvitations(organization, target);
        store.audit(organization, actor, target, action, grants);
    }

    private void lockAndRequireManager(UUID actor, UUID organization) {
        if (!store.lock(organization)) {
            throw forbidden();
        }
        requireManager(actor, organization);
    }

    private void requireManager(UUID actor, UUID organization) {
        if (!access(actor, organization).contains(OrganizationGrant.MEMBERS)) {
            throw forbidden();
        }
    }

    private void requireActiveAccount(UUID account) {
        accounts.findById(account).filter(User::isActive).filter(user -> user.getRole() == User.Role.ORGANIZER)
                .orElseThrow(this::notFound);
    }

    private void requireInvitationTarget(UUID account, Set<OrganizationGrant> grants) {
        accounts.findById(account).filter(User::isActive)
                .filter(user -> user.getRole() == User.Role.ORGANIZER
                        || (user.getRole() == User.Role.STAFF && grants.equals(Set.of(OrganizationGrant.ADMISSION))))
                .orElseThrow(this::notFound);
    }

    private boolean activeManager(Member member) {
        return member.active() && member.membershipActive() && "ORGANIZER".equals(member.role())
                && member.grants().contains(OrganizationGrant.MEMBERS);
    }

    private String hash(String code) {
        try {
            return HexFormat.of().formatHex(
                    MessageDigest.getInstance("SHA-256").digest(code.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    private AppException forbidden() {
        return new AppException(ErrorCode.FORBIDDEN, "error.forbidden");
    }

    private AppException notFound() {
        return new AppException(ErrorCode.RESOURCE_NOT_FOUND, "error.resource-not-found");
    }

    private AppException conflict() {
        return new AppException(ErrorCode.CONFLICT, "error.conflict");
    }

    public record InviteCode(String code, Instant expiresAt) {}
}
