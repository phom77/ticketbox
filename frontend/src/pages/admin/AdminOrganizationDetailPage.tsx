import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { getOrganizationStats, type OrganizationStats } from '../../api/management/insights';
import {
  getAdminOrganizationProfile,
  type OrganizationProfile,
} from '../../api/organizationProfile';
import { ApiClientError } from '../../api/client';
import { getOperationsEvents, type OperationsEventRow } from '../../api/operations';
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
import {
  getSalesPermission,
  setSalesPermission,
  type SalesPermission,
} from '../../api/businessSettings';
import { AdminConfirmDialog } from '../../components/admin/AdminConfirmDialog';
import { AdminPageHeader } from '../../components/admin/AdminPageHeader';
import { AdminSection } from '../../components/admin/AdminSection';
import { DataTable, type DataTableColumn } from '../../components/admin/DataTable';
import { DescriptionList } from '../../components/admin/DescriptionList';
import { KpiTile } from '../../components/admin/KpiTile';
import { LifecycleBadge, SalesBadge, StatusBadge } from '../../components/admin/StatusBadge';
import { useToast } from '../../components/feedback/toast-context';
import { currency, numberFormatter } from '../../data/formatters';
import { formatAdminDate, formatAdminDateTime } from '../../features/format/adminDateTime';
import { PlatformTabs } from './platform/PlatformTabs';
import './platform/platform.css';

const integer = numberFormatter();
const TABS = ['overview', 'events', 'members', 'sessions', 'settings'] as const;
type Tab = (typeof TABS)[number];

type Loaded = {
  profile: OrganizationProfile | null;
  name: string;
  createdAt?: string;
  members: OrganizationMember[];
  invites: PendingOrganizerInvite[];
  sessions: SupportSession[];
  stats?: OrganizationStats;
};

/** One organization: figures and actions on top, then Overview, Events, Members, Support sessions and Settings. */
export function AdminOrganizationDetailPage() {
  const { t } = useTranslation();
  const toast = useToast();
  const { organizationId = '' } = useParams();
  const [params, setParams] = useSearchParams();
  const requested = params.get('tab');
  const tab: Tab = TABS.find((item) => item === requested) ?? 'overview';
  const [data, setData] = useState<Loaded | null>(null);
  const [error, setError] = useState(false);
  const [missing, setMissing] = useState(false);
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const [locking, setLocking] = useState<OrganizationMember | null>(null);
  const [migrating, setMigrating] = useState<OrganizationMember | null>(null);
  const [workEmail, setWorkEmail] = useState('');
  const [replacement, setReplacement] = useState('');
  const [events, setEvents] = useState<OperationsEventRow[] | 'error' | undefined>();
  const [permission, setPermission] = useState<SalesPermission | 'error' | undefined>();
  const [salesChange, setSalesChange] = useState<boolean | null>(null);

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
      getSupportSessions(organizationId, 0, 10, signal),
      getOrganizationStats(signal).catch(() => [] as OrganizationStats[]),
    ])
      .then(([organizations, profile, members, invites, sessions, stats]) => {
        if (signal.aborted) return;
        const organization = organizations.find((item) => item.id === organizationId);
        if (!organization) {
          setMissing(true);
          return;
        }
        setData({
          profile,
          name: organization.name,
          createdAt: organization.createdAt,
          members,
          invites,
          sessions,
          stats: stats.find((row) => row.organizationId === organizationId),
        });
        setError(false);
      })
      .catch(() => {
        if (!signal.aborted) setError(true);
      });
    return () => controller.abort();
  }, [organizationId, revision]);

  useEffect(() => {
    if (tab !== 'events') return;
    const controller = new AbortController();
    getOperationsEvents('admin', { organizationId, size: 50 }, controller.signal)
      .then((page) => setEvents(page.content))
      .catch(() => {
        if (!controller.signal.aborted) setEvents('error');
      });
    return () => controller.abort();
  }, [tab, organizationId]);

  useEffect(() => {
    if (tab !== 'settings') return;
    const controller = new AbortController();
    getSalesPermission(organizationId, controller.signal)
      .then(setPermission)
      .catch(() => {
        if (!controller.signal.aborted) setPermission('error');
      });
    return () => controller.abort();
  }, [tab, organizationId]);

  async function change(action: () => Promise<string | void>) {
    if (busy) return;
    setBusy(true);
    try {
      const message = await action();
      if (message) toast.success(message);
      setRevision((value) => value + 1);
    } catch (failure) {
      toast.error(
        failure instanceof Error ? failure.message : t('admin-platform:orgs_actionError'),
      );
    } finally {
      setBusy(false);
      setLocking(null);
    }
  }

  const back = (
    <Link className="admin-secondary-action" to="/admin/organizations">
      {t('admin-platform:org_back')}
    </Link>
  );
  if (missing) {
    return (
      <>
        <AdminPageHeader title={t('admin-platform:org_notFound')} actions={back} />
        <AdminSection>
          <p>{t('admin-platform:org_notFoundHelp')}</p>
        </AdminSection>
      </>
    );
  }
  if (error) {
    return (
      <>
        <AdminPageHeader title={t('admin-platform:orgs_title')} actions={back} />
        <p role="alert" className="admin-notice error platform-error">
          {t('admin-platform:orgs_loadError')}
          <button
            type="button"
            className="admin-secondary-action ops-compact"
            onClick={() => {
              setError(false);
              setRevision((value) => value + 1);
            }}
          >
            {t('admin-platform:retry')}
          </button>
        </p>
      </>
    );
  }
  if (!data) {
    return (
      <>
        <AdminPageHeader title={t('admin-platform:orgs_title')} actions={back} />
        <p role="status">{t('admin-platform:loading')}</p>
      </>
    );
  }

  const { profile, members, invites, sessions, stats } = data;
  const hasManager = members.some(
    (member) => member.role === 'ORGANIZER' && member.active && member.grants.includes('MEMBERS'),
  );
  const roleLabel = (role: string) =>
    t(`admin-platform:role_${role}`, { defaultValue: t('admin-platform:role_member') });

  const memberColumns: DataTableColumn<OrganizationMember>[] = [
    {
      key: 'name',
      header: t('admin-platform:members_colName'),
      cell: (member) => (
        <>
          <strong>{member.fullName}</strong>
          <span className="platform-secondary">{member.email}</span>
        </>
      ),
    },
    {
      key: 'role',
      header: t('admin-platform:members_colRole'),
      cell: (member) => roleLabel(member.role),
    },
    {
      key: 'grants',
      header: t('admin-platform:members_colPermissions'),
      cell: (member) =>
        member.grants.length
          ? member.grants.map((grant) => t(`admin-platform:grant_${grant}`)).join(', ')
          : '—',
    },
    {
      key: 'status',
      header: t('admin-platform:members_colStatus'),
      cell: (member) => (
        <StatusBadge tone={member.active ? 'success' : 'neutral'}>
          {t(member.active ? 'admin-platform:members_active' : 'admin-platform:members_locked')}
        </StatusBadge>
      ),
    },
    {
      key: 'actions',
      header: t('admin-platform:members_colActions'),
      hideHeader: true,
      interactive: true,
      align: 'end',
      cell: (member) => (
        <div className="platform-cell-actions">
          {member.role === 'AUDIENCE' ? (
            <button
              type="button"
              className="admin-secondary-action ops-compact"
              onClick={() => {
                setWorkEmail('');
                setMigrating(member);
              }}
            >
              {t('admin-platform:members_migrate')}
            </button>
          ) : null}
          {member.role === 'ORGANIZER' ? (
            <button
              type="button"
              className="admin-secondary-action ops-compact"
              disabled={busy}
              onClick={() => setLocking(member)}
            >
              {t(member.active ? 'admin-platform:members_lock' : 'admin-platform:members_unlock')}
            </button>
          ) : null}
        </div>
      ),
    },
  ];

  const eventColumns: DataTableColumn<OperationsEventRow>[] = [
    {
      key: 'title',
      header: t('admin-platform:events_colEvent'),
      cell: (row) => <strong>{row.title}</strong>,
    },
    {
      key: 'next',
      header: t('admin-platform:events_colNext'),
      cell: (row) =>
        row.nextStartsAt
          ? formatAdminDateTime(row.nextStartsAt)
          : t('admin-platform:events_noNext'),
    },
    {
      key: 'lifecycle',
      header: t('admin-platform:events_colLifecycle'),
      cell: (row) => <LifecycleBadge status={row.lifecycle} />,
    },
    {
      key: 'sales',
      header: t('admin-platform:events_colSales'),
      cell: (row) => <SalesBadge status={row.sales} />,
    },
  ];

  const sessionColumns: DataTableColumn<SupportSession>[] = [
    {
      key: 'admin',
      header: t('admin-platform:sessions_colAdmin'),
      cell: (session) => (
        <>
          <strong>{session.adminName}</strong>
          <span className="platform-secondary">{session.adminEmail}</span>
        </>
      ),
    },
    {
      key: 'started',
      header: t('admin-platform:sessions_colStarted'),
      cell: (session) => formatAdminDateTime(session.startedAt),
    },
    {
      key: 'seen',
      header: t('admin-platform:sessions_colLastSeen'),
      cell: (session) => formatAdminDateTime(session.lastSeenAt),
    },
  ];

  return (
    <div className="admin-org-detail">
      <AdminPageHeader
        title={data.name}
        description={
          data.createdAt
            ? t('admin-platform:org_joined', { date: formatAdminDate(data.createdAt) })
            : undefined
        }
        actions={
          <>
            {back}
            <Link
              className="admin-secondary-action"
              to={'/organizer?' + new URLSearchParams({ organization: organizationId })}
            >
              {t('admin-platform:org_openWorkspace')}
            </Link>
            <Link
              className="admin-primary-action"
              to={'/admin/events/new?' + new URLSearchParams({ organization: organizationId })}
            >
              {t('admin-platform:org_createEvent')}
            </Link>
          </>
        }
      />
      <div className="platform-kpis">
        <KpiTile
          label={t('admin-platform:kpi_liveEvents')}
          value={integer.format(stats?.liveEvents ?? 0)}
        />
        <KpiTile
          label={t('admin-platform:kpi_netSales')}
          value={currency.format(stats?.netSales ?? 0)}
          footnote={t('admin-platform:kpi_last30')}
        />
        <KpiTile
          label={t('admin-platform:kpi_orders')}
          value={integer.format(stats?.orders ?? 0)}
          footnote={t('admin-platform:kpi_last30')}
        />
        <KpiTile label={t('admin-platform:kpi_members')} value={integer.format(members.length)} />
      </div>
      <PlatformTabs
        label={t('admin-platform:org_tabs')}
        value={tab}
        onChange={(next) => {
          const nextParams = new URLSearchParams(params);
          if (next === 'overview') nextParams.delete('tab');
          else nextParams.set('tab', next);
          setParams(nextParams, { replace: true });
        }}
        tabs={TABS.map((id) => ({
          id,
          label: t(`admin-platform:org_tab_${id}`),
          count: id === 'members' ? members.length : undefined,
        }))}
      >
        {tab === 'overview' ? (
          <AdminSection title={t('admin-platform:org_profile')}>
            {profile ? (
              <DescriptionList
                items={[
                  { label: t('admin-platform:profile_email'), value: profile.contactEmail },
                  { label: t('admin-platform:profile_phone'), value: profile.contactPhone },
                  { label: t('admin-platform:profile_website'), value: profile.website },
                  { label: t('admin-platform:profile_legalName'), value: profile.legalName },
                  { label: t('admin-platform:profile_taxCode'), value: profile.taxCode },
                  { label: t('admin-platform:profile_address'), value: profile.billingAddress },
                  { label: t('admin-platform:profile_timezone'), value: profile.reportingTimezone },
                  { label: t('admin-platform:profile_currency'), value: profile.reportingCurrency },
                ]}
              />
            ) : (
              <p>{t('admin-platform:org_noProfile')}</p>
            )}
          </AdminSection>
        ) : null}

        {tab === 'events' ? (
          <AdminSection title={t('admin-platform:org_tab_events')}>
            {events === 'error' ? (
              <p role="alert">{t('admin-platform:events_error')}</p>
            ) : (
              <DataTable
                caption={t('admin-platform:org_tab_events')}
                columns={eventColumns}
                rows={Array.isArray(events) ? events : []}
                rowKey={(row) => row.id}
                getRowHref={(row) => `/admin/events/${row.id}`}
                loading={events === undefined}
                empty={<p>{t('admin-platform:events_empty')}</p>}
              />
            )}
          </AdminSection>
        ) : null}

        {tab === 'members' ? (
          <>
            <AdminSection
              title={t('admin-platform:org_tab_members')}
              description={t('admin-platform:members_help')}
            >
              <DataTable
                caption={t('admin-platform:org_tab_members')}
                columns={memberColumns}
                rows={members}
                rowKey={(member) => member.accountId}
                empty={<p>{t('admin-platform:members_empty')}</p>}
              />
            </AdminSection>
            {invites.length ? (
              <AdminSection title={t('admin-platform:invites_title')}>
                <DataTable
                  caption={t('admin-platform:invites_title')}
                  columns={[
                    {
                      key: 'email',
                      header: t('admin-platform:invites_colEmail'),
                      cell: (invite: PendingOrganizerInvite) => invite.email,
                    },
                    {
                      key: 'state',
                      header: t('admin-platform:invites_colState'),
                      cell: (invite: PendingOrganizerInvite) =>
                        t(
                          invite.delivered
                            ? 'admin-platform:invites_sent'
                            : 'admin-platform:invites_queued',
                        ),
                    },
                    {
                      key: 'expires',
                      header: t('admin-platform:invites_colExpires'),
                      cell: (invite: PendingOrganizerInvite) =>
                        formatAdminDateTime(invite.expiresAt),
                    },
                  ]}
                  rows={invites}
                  rowKey={(invite) => invite.id}
                />
              </AdminSection>
            ) : null}
            {!hasManager ? (
              <AdminSection
                title={t('admin-platform:recover_title')}
                description={t('admin-platform:recover_help')}
              >
                <form
                  className="platform-form"
                  onSubmit={(event) => {
                    event.preventDefault();
                    void change(async () => {
                      await recoverOrganizationManager(organizationId, replacement.trim());
                      setReplacement('');
                      return t('admin-platform:recover_done');
                    });
                  }}
                >
                  <div className="platform-field">
                    <label htmlFor="recover-email">{t('admin-platform:recover_email')}</label>
                    <div className="platform-field-input">
                      <input
                        id="recover-email"
                        type="email"
                        required
                        maxLength={254}
                        value={replacement}
                        onChange={(event) => setReplacement(event.target.value)}
                      />
                    </div>
                  </div>
                  <div className="platform-form-footer">
                    <button className="admin-secondary-action" disabled={busy}>
                      {t('admin-platform:recover_submit')}
                    </button>
                  </div>
                </form>
              </AdminSection>
            ) : null}
          </>
        ) : null}

        {tab === 'sessions' ? (
          <AdminSection
            title={t('admin-platform:org_tab_sessions')}
            description={t('admin-platform:sessions_help')}
          >
            <DataTable
              caption={t('admin-platform:org_tab_sessions')}
              columns={sessionColumns}
              rows={sessions}
              rowKey={(session) => session.id}
              empty={<p>{t('admin-platform:sessions_empty')}</p>}
            />
          </AdminSection>
        ) : null}

        {tab === 'settings' ? (
          <AdminSection
            title={t('admin-platform:sales_title')}
            description={t('admin-platform:sales_description')}
          >
            {permission === 'error' ? (
              <p role="alert">{t('admin-platform:sales_error')}</p>
            ) : !permission ? (
              <p role="status">{t('admin-platform:loading')}</p>
            ) : (
              <div className="platform-form">
                <label className="platform-switch">
                  <input
                    type="checkbox"
                    role="switch"
                    checked={permission.enabled}
                    disabled={busy}
                    onChange={(event) => setSalesChange(event.target.checked)}
                  />
                  <span>
                    <strong>{t('admin-platform:sales_toggle')}</strong>
                    <span className="platform-field-hint">
                      {t(
                        permission.enabled
                          ? 'admin-platform:sales_onHint'
                          : 'admin-platform:sales_offHint',
                      )}
                    </span>
                  </span>
                </label>
                {permission.effective && !permission.enabled ? (
                  <p className="platform-note">{t('admin-platform:sales_effective')}</p>
                ) : null}
                {permission.updatedAt ? (
                  <p className="platform-note">
                    {t('admin-platform:sales_updated', {
                      name: permission.updatedBy ?? t('admin-platform:unknownPerson'),
                      date: formatAdminDateTime(permission.updatedAt),
                    })}
                  </p>
                ) : null}
              </div>
            )}
          </AdminSection>
        ) : null}
      </PlatformTabs>

      {salesChange !== null ? (
        <AdminConfirmDialog
          title={t(
            salesChange
              ? 'admin-platform:sales_confirmOnTitle'
              : 'admin-platform:sales_confirmOffTitle',
            { name: data.name },
          )}
          description={t(
            salesChange ? 'admin-platform:sales_onHint' : 'admin-platform:sales_offHint',
          )}
          confirmLabel={t(
            salesChange ? 'admin-platform:sales_confirmOn' : 'admin-platform:sales_confirmOff',
          )}
          destructive={!salesChange}
          loading={busy}
          onClose={() => setSalesChange(null)}
          onConfirm={() => {
            const enabled = salesChange;
            setBusy(true);
            setSalesPermission(organizationId, enabled)
              .then((result) => {
                setPermission(result.data);
                toast.success(
                  t(enabled ? 'admin-platform:sales_enabled' : 'admin-platform:sales_disabled'),
                );
              })
              .catch((failure: unknown) =>
                toast.error(
                  failure instanceof Error ? failure.message : t('admin-platform:orgs_actionError'),
                ),
              )
              .finally(() => {
                setBusy(false);
                setSalesChange(null);
              });
          }}
        />
      ) : null}

      {locking ? (
        <AdminConfirmDialog
          title={t(locking.active ? 'admin-platform:lock_title' : 'admin-platform:unlock_title', {
            name: locking.fullName,
          })}
          description={t(
            locking.active ? 'admin-platform:lock_body' : 'admin-platform:unlock_body',
            {
              name: locking.fullName,
            },
          )}
          confirmLabel={t(
            locking.active ? 'admin-platform:members_lock' : 'admin-platform:members_unlock',
          )}
          cancelLabel={t('admin-platform:cancel')}
          destructive={locking.active}
          loading={busy}
          onConfirm={() =>
            void change(async () => {
              await setOrganizationMemberActivity(
                organizationId,
                locking.accountId,
                !locking.active,
              );
              return t(locking.active ? 'admin-platform:lock_done' : 'admin-platform:unlock_done');
            })
          }
          onClose={() => setLocking(null)}
        />
      ) : null}

      {migrating ? (
        <AdminConfirmDialog
          title={t('admin-platform:migrate_title', { name: migrating.fullName })}
          description={t('admin-platform:migrate_body')}
          confirmLabel={t('admin-platform:members_migrate')}
          cancelLabel={t('admin-platform:cancel')}
          destructive={false}
          loading={busy}
          confirmDisabled={!/^\S+@\S+\.\S+$/.test(workEmail.trim())}
          onConfirm={() =>
            void change(async () => {
              const result = await migrateOrganizationMember(
                organizationId,
                migrating.accountId,
                workEmail.trim(),
              );
              if (result.outcome === 'QUEUED' || result.outcome === 'PENDING') setMigrating(null);
              return t(`admin-platform:migrate_${result.outcome}`);
            })
          }
          onClose={() => setMigrating(null)}
        >
          <div className="platform-field">
            <label htmlFor="migrate-email">{t('admin-platform:migrate_email')}</label>
            <div className="platform-field-input">
              <input
                id="migrate-email"
                type="email"
                value={workEmail}
                onChange={(event) => setWorkEmail(event.target.value)}
              />
            </div>
          </div>
        </AdminConfirmDialog>
      ) : null}
    </div>
  );
}
