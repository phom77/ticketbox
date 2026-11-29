import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router-dom';
import { ApiClientError } from '../../api/client';
import {
  getAdminOrganizationProfile,
  type OrganizationProfile,
} from '../../api/organizationProfile';
import {
  getApprovedOrganizations,
  getPlatformOrganizationInvites,
  getPlatformOrganizationMembers,
  getSupportSessions,
  migrateOrganizationMember,
  recoverOrganizationManager,
  setOrganizationMemberActivity,
  type OrganizationMember,
  type PendingOrganizerInvite,
  type SupportSession,
} from '../../api/organizations';
import { AdminPageHeader } from '../../components/admin/AdminPageHeader';
import { useToast } from '../../components/feedback/toast-context';
import { dateFormatter } from '../../data/formatters';
import './AdminOrganizations.css';

const dateTime = dateFormatter({ dateStyle: 'medium', timeStyle: 'short' });

type Loaded = {
  profile: OrganizationProfile | null;
  name: string;
  members: OrganizationMember[];
  invites: PendingOrganizerInvite[];
  sessions: SupportSession[];
};

function Fact({ label, value }: { label: string; value?: string | null }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{value || '—'}</dd>
    </div>
  );
}

/** One organization: profile, members and invites, recent support sessions and the support actions. */
export function AdminOrganizationDetailPage() {
  const { t } = useTranslation();
  const toast = useToast();
  const { organizationId = '' } = useParams();
  const [data, setData] = useState<Loaded | null>(null);
  const [error, setError] = useState('');
  const [missing, setMissing] = useState(false);
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const [migration, setMigration] = useState('');
  const [workEmail, setWorkEmail] = useState('');
  const [replacement, setReplacement] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    void Promise.all([
      getApprovedOrganizations(signal),
      getAdminOrganizationProfile(organizationId, signal).catch((failure: unknown) => {
        if (failure instanceof ApiClientError && failure.status === 404) return null;
        throw failure;
      }),
      getPlatformOrganizationMembers(organizationId, signal),
      getPlatformOrganizationInvites(organizationId, signal),
      getSupportSessions(organizationId, 0, 10, signal).then((page) => page.content),
    ])
      .then(([organizations, profile, members, invites, sessions]) => {
        if (signal.aborted) return;
        const organization = organizations.find((item) => item.id === organizationId);
        if (!organization) {
          setMissing(true);
          return;
        }
        setData({ profile, name: organization.name, members, invites, sessions });
        setError('');
      })
      .catch((failure: unknown) => {
        if (!signal.aborted)
          setError(
            failure instanceof Error
              ? failure.message
              : t('admin:adminOrganizationsPage_khongTheTaiDanhSachToChuc'),
          );
      });
    return () => controller.abort();
  }, [organizationId, revision, t]);

  async function change(action: () => Promise<string | void>) {
    if (busy) return;
    setBusy(true);
    try {
      const message = await action();
      if (message) toast.success(message);
      setRevision((value) => value + 1);
    } catch (failure) {
      toast.error(
        failure instanceof Error
          ? failure.message
          : t('admin:adminOrganizationsPage_khongTheLuuThayDoi'),
      );
    } finally {
      setBusy(false);
    }
  }

  const back = (
    <Link className="admin-secondary-action" to="/admin/organizations">
      {t('admin:ops_orgBack')}
    </Link>
  );
  if (missing) {
    return (
      <>
        <AdminPageHeader title={t('admin:ops_orgNotFound')} actions={back} />
        <section className="ops-empty">
          <p>{t('admin:ops_orgNotFoundHelp')}</p>
        </section>
      </>
    );
  }
  if (error) {
    return (
      <>
        <AdminPageHeader title={t('shared:partnerOrganizations')} actions={back} />
        <p role="alert" className="admin-notice error">
          {error}{' '}
          <button
            type="button"
            className="admin-secondary-action ops-compact"
            onClick={() => {
              setError('');
              setRevision((value) => value + 1);
            }}
          >
            {t('admin:orderSupportSections_thuLai')}
          </button>
        </p>
      </>
    );
  }
  if (!data) {
    return (
      <>
        <AdminPageHeader title={t('shared:partnerOrganizations')} actions={back} />
        <p role="status">{t('admin:adminOrganizationsPage_dangTaiToChuc')}</p>
      </>
    );
  }

  const { profile, members, invites, sessions } = data;
  const hasManager = members.some(
    (member) => member.role === 'ORGANIZER' && member.active && member.grants.includes('MEMBERS'),
  );
  return (
    <div className="admin-org-detail">
      <AdminPageHeader
        title={data.name}
        description={t('admin:ops_orgDetailIntro')}
        actions={
          <>
            {back}
            <Link
              className="admin-secondary-action"
              to={'/organizer?' + new URLSearchParams({ organization: organizationId })}
            >
              {t('admin:ops_orgOpenWorkspace')}
            </Link>
            <Link
              className="admin-primary-action"
              to={'/admin/events/new?' + new URLSearchParams({ organization: organizationId })}
            >
              {t('admin:ops_orgCreateEvent')}
            </Link>
          </>
        }
      />

      <section className="organization-panel" aria-labelledby="org-profile">
        <h2 id="org-profile">{t('admin:ops_orgProfile')}</h2>
        {profile ? (
          <dl className="admin-org-facts">
            <Fact label={t('admin:ops_orgContactEmail')} value={profile.contactEmail} />
            <Fact label={t('admin:ops_orgContactPhone')} value={profile.contactPhone} />
            <Fact label={t('admin:ops_orgWebsite')} value={profile.website} />
            <Fact label={t('admin:ops_orgLegalName')} value={profile.legalName} />
            <Fact label={t('admin:ops_orgTaxCode')} value={profile.taxCode} />
            <Fact label={t('admin:ops_orgBillingAddress')} value={profile.billingAddress} />
            <Fact label={t('admin:ops_orgTimezone')} value={profile.reportingTimezone} />
            <Fact label={t('admin:ops_orgCurrency')} value={profile.reportingCurrency} />
          </dl>
        ) : (
          <p>{t('admin:ops_orgNoProfile')}</p>
        )}
      </section>

      <section className="organization-panel" aria-labelledby="org-members">
        <h2 id="org-members">
          {t('admin:ops_orgMembers')}
          <span className="ops-count">{members.length}</span>
        </h2>
        {members.length ? (
          <ul className="organization-list">
            {members.map((member) => (
              <li key={member.accountId}>
                <strong>{member.fullName}</strong> · {member.email}{' '}
                {member.role === 'AUDIENCE' ? (
                  <button
                    type="button"
                    className="admin-secondary-action ops-compact"
                    onClick={() => {
                      setWorkEmail('');
                      setMigration(member.accountId);
                    }}
                  >
                    {t('shared:partnerMigrateMember')}
                  </button>
                ) : null}
                {member.role === 'ORGANIZER' ? (
                  <button
                    type="button"
                    className="admin-secondary-action ops-compact"
                    disabled={busy}
                    onClick={() =>
                      void change(async () => {
                        await setOrganizationMemberActivity(
                          organizationId,
                          member.accountId,
                          !member.active,
                        );
                        return t(member.active ? 'admin:ops_orgLocked' : 'admin:ops_orgUnlocked');
                      })
                    }
                  >
                    {t(member.active ? 'shared:partnerLock' : 'shared:partnerUnlock')}
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <section className="ops-empty">
            <p>{t('admin:ops_orgNoMembers')}</p>
          </section>
        )}
        {migration ? (
          <form
            className="organization-form"
            onSubmit={(event) => {
              event.preventDefault();
              void change(async () => {
                const result = await migrateOrganizationMember(
                  organizationId,
                  migration,
                  workEmail,
                );
                if (result.outcome === 'QUEUED' || result.outcome === 'PENDING') setMigration('');
                return t(`shared:partnerInvite_${result.outcome}`);
              });
            }}
          >
            <label className="admin-field">
              {t('shared:partnerEmail')}
              <input
                required
                type="email"
                value={workEmail}
                onChange={(event) => setWorkEmail(event.target.value)}
              />
            </label>
            <button className="admin-primary-action" disabled={busy}>
              {t('shared:partnerMigrateMember')}
            </button>
          </form>
        ) : null}
        {invites.length ? (
          <>
            <h3>{t('shared:partnerPendingInvites')}</h3>
            <ul className="organization-list">
              {invites.map((invite) => (
                <li key={invite.id}>
                  {invite.email} ·{' '}
                  {t(invite.delivered ? 'shared:partnerInviteSent' : 'shared:partnerInvite_QUEUED')}
                </li>
              ))}
            </ul>
          </>
        ) : null}
        {!hasManager ? (
          <form
            className="organization-form"
            onSubmit={(event) => {
              event.preventDefault();
              void change(async () => {
                await recoverOrganizationManager(organizationId, replacement.trim());
                setReplacement('');
                return t('admin:ops_orgManagerRecovered');
              });
            }}
          >
            <label className="admin-field">
              {t('admin:adminOrganizationsPage_emailQuanLyMoi')}
              <input
                type="email"
                required
                maxLength={254}
                value={replacement}
                onChange={(event) => setReplacement(event.target.value)}
              />
            </label>
            <button className="admin-secondary-action" disabled={busy}>
              {t('admin:adminOrganizationsPage_khoiPhucQuyenQuanLy')}
            </button>
          </form>
        ) : null}
      </section>

      <section className="organization-panel" aria-labelledby="org-sessions">
        <h2 id="org-sessions">{t('admin:ops_orgSessions')}</h2>
        <p className="operations-dashboard-caption">{t('admin:ops_orgSessionsHelp')}</p>
        {sessions.length ? (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>{t('admin:ops_orgSessionAdmin')}</th>
                  <th>{t('admin:ops_orgSessionStarted')}</th>
                  <th>{t('admin:ops_orgSessionLastSeen')}</th>
                </tr>
              </thead>
              <tbody>
                {sessions.map((session) => (
                  <tr key={session.id}>
                    <td>
                      {session.adminName}
                      <span className="admin-table-secondary">{session.adminEmail}</span>
                    </td>
                    <td>{dateTime.format(new Date(session.startedAt))}</td>
                    <td>{dateTime.format(new Date(session.lastSeenAt))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <section className="ops-empty">
            <p>{t('admin:ops_orgNoSessions')}</p>
          </section>
        )}
      </section>
    </div>
  );
}
