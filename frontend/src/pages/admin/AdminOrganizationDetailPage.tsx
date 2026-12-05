import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams, useSearchParams } from 'react-router-dom';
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
import {
  Badge,
  Button,
  ButtonLink,
  Callout,
  Card,
  ConfirmDialog,
  DataTable,
  DescriptionList,
  EmptyState,
  Field,
  KpiCard,
  LifecycleBadge,
  Page,
  PageHeader,
  SalesBadge,
  Tabs,
  TextInput,
  Thumbnail,
  type DataTableColumn,
} from '../../components/ui';
import { useToast } from '../../components/feedback/toast-context';
import { formatMoney, numberFormatter } from '../../data/formatters';
import { formatAdminDate, formatAdminDateTime } from '../../features/format/adminDateTime';
import '../../features/workspace/adminDashboardEvents.css';
import '../../features/workspace/adminDirectory.css';

const integer = numberFormatter();
const TAB_PREFIX = 'organization-detail';
const TABS = ['overview', 'events', 'members', 'sessions', 'settings'] as const;
type Tab = (typeof TABS)[number];

type Loaded = {
  profile: OrganizationProfile | null;
  name: string;
  createdAt?: string;
  status?: string;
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
          status: organization.status,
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

  const backLink = { to: '/admin/organizations', label: t('admin-platform:org_back') };
  if (missing) {
    return (
      <Page>
        <PageHeader title={t('admin-platform:org_notFound')} back={backLink} />
        <Card>
          <p>{t('admin-platform:org_notFoundHelp')}</p>
        </Card>
      </Page>
    );
  }
  if (error) {
    return (
      <Page>
        <PageHeader title={t('admin-platform:orgs_title')} back={backLink} />
        <div role="alert">
          <EmptyState
            title={t('admin-platform:orgs_loadError')}
            action={
              <Button
                size="sm"
                onClick={() => {
                  setError(false);
                  setRevision((value) => value + 1);
                }}
              >
                {t('admin-platform:retry')}
              </Button>
            }
          />
        </div>
      </Page>
    );
  }
  if (!data) {
    return (
      <Page>
        <PageHeader title={t('admin-platform:orgs_title')} back={backLink} />
        <div role="status" className="adm-loading">
          <span className="sr-only">{t('admin-platform:loading')}</span>
          <span className="tb-skeleton" aria-hidden="true" />
        </div>
      </Page>
    );
  }

  const { profile, members, invites, sessions, stats } = data;
  const hasManager = members.some(
    (member) => member.role === 'ORGANIZER' && member.active && member.grants.includes('MEMBERS'),
  );
  const roleLabel = (role: string) =>
    t(`admin-platform:role_${role}`, { defaultValue: t('admin-platform:role_member') });
  const organizerQuery = new URLSearchParams({ organization: organizationId });

  const memberColumns: DataTableColumn<OrganizationMember>[] = [
    {
      key: 'name',
      header: t('admin-platform:members_colName'),
      cell: (member) => (
        <>
          <strong>{member.fullName}</strong>
          <span className="adm-muted adm-block">{member.email}</span>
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
        <Badge tone={member.active ? 'success' : 'neutral'} dot={member.active}>
          {t(member.active ? 'admin-platform:members_active' : 'admin-platform:members_locked')}
        </Badge>
      ),
    },
    {
      key: 'actions',
      header: t('admin-platform:members_colActions'),
      hideHeader: true,
      interactive: true,
      align: 'end',
      cell: (member) => (
        <span className="adm-badges">
          {member.role === 'AUDIENCE' ? (
            <Button
              size="sm"
              onClick={() => {
                setWorkEmail('');
                setMigrating(member);
              }}
            >
              {t('admin-platform:members_migrate')}
            </Button>
          ) : null}
          {member.role === 'ORGANIZER' ? (
            <Button size="sm" disabled={busy} onClick={() => setLocking(member)}>
              {t(member.active ? 'admin-platform:members_lock' : 'admin-platform:members_unlock')}
            </Button>
          ) : null}
        </span>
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
      mono: true,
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
          <span className="adm-muted adm-block">{session.adminEmail}</span>
        </>
      ),
    },
    {
      key: 'started',
      header: t('admin-platform:sessions_colStarted'),
      mono: true,
      cell: (session) => formatAdminDateTime(session.startedAt),
    },
    {
      key: 'seen',
      header: t('admin-platform:sessions_colLastSeen'),
      mono: true,
      cell: (session) => formatAdminDateTime(session.lastSeenAt),
    },
  ];

  const inviteColumns: DataTableColumn<PendingOrganizerInvite>[] = [
    {
      key: 'email',
      header: t('admin-platform:invites_colEmail'),
      cell: (invite) => invite.email,
    },
    {
      key: 'state',
      header: t('admin-platform:invites_colState'),
      cell: (invite) =>
        t(invite.delivered ? 'admin-platform:invites_sent' : 'admin-platform:invites_queued'),
    },
    {
      key: 'expires',
      header: t('admin-platform:invites_colExpires'),
      mono: true,
      cell: (invite) => formatAdminDateTime(invite.expiresAt),
    },
  ];

  return (
    <Page>
      <PageHeader
        variant="entity"
        back={backLink}
        media={<Thumbnail src={null} alt="" fallback={data.name} size="lg" />}
        title={data.name}
        badges={
          data.status ? (
            <Badge
              tone={data.status === 'ACTIVE' ? 'success' : 'neutral'}
              dot={data.status === 'ACTIVE'}
            >
              {t(
                data.status === 'ACTIVE'
                  ? 'admin-platform:orgs_active'
                  : 'admin-platform:orgs_inactive',
              )}
            </Badge>
          ) : undefined
        }
        description={
          data.createdAt
            ? t('admin-platform:org_joined', { date: formatAdminDate(data.createdAt) })
            : undefined
        }
        actions={
          <>
            <ButtonLink to={'/organizer?' + organizerQuery}>
              {t('admin-platform:org_openWorkspace')}
            </ButtonLink>
            <ButtonLink variant="primary" to={'/admin/events/new?' + organizerQuery}>
              {t('admin-platform:org_createEvent')}
            </ButtonLink>
          </>
        }
      />
      <div className="adm-kpis">
        <KpiCard
          label={t('admin-platform:kpi_liveEvents')}
          value={integer.format(stats?.liveEvents ?? 0)}
        />
        <KpiCard
          label={t('admin-platform:kpi_netSales')}
          value={formatMoney(stats?.netSales ?? 0, 'VND')}
          hint={t('admin-platform:kpi_last30')}
        />
        <KpiCard
          label={t('admin-platform:kpi_orders')}
          value={integer.format(stats?.orders ?? 0)}
          hint={t('admin-platform:kpi_last30')}
        />
        <KpiCard label={t('admin-platform:kpi_members')} value={integer.format(members.length)} />
      </div>
      <div className="adm-tabs">
        <Tabs
          label={t('admin-platform:org_tabs')}
          idPrefix={TAB_PREFIX}
          value={tab}
          onChange={(next) => {
            const nextParams = new URLSearchParams(params);
            if (next === 'overview') nextParams.delete('tab');
            else nextParams.set('tab', next);
            setParams(nextParams, { replace: true });
          }}
          tabs={TABS.map((value) => ({
            value,
            label: t(`admin-platform:org_tab_${value}`),
            count: value === 'members' ? members.length : undefined,
          }))}
        />
      </div>
      <div
        role="tabpanel"
        id={`${TAB_PREFIX}-${tab}`}
        aria-labelledby={`${TAB_PREFIX}-tab-${tab}`}
        tabIndex={0}
        className="adm-tabpanel adm-stack"
      >
        {tab === 'overview' ? (
          <Card title={t('admin-platform:org_profile')}>
            {profile ? (
              <DescriptionList
                columns={3}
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
          </Card>
        ) : null}

        {tab === 'events' ? (
          <Card title={t('admin-platform:org_tab_events')} padding="none">
            {events === 'error' ? (
              <div role="alert">
                <EmptyState title={t('admin-platform:events_error')} />
              </div>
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
          </Card>
        ) : null}

        {tab === 'members' ? (
          <>
            <Card
              title={t('admin-platform:org_tab_members')}
              description={t('admin-platform:members_help')}
              padding="none"
            >
              <DataTable
                caption={t('admin-platform:org_tab_members')}
                columns={memberColumns}
                rows={members}
                rowKey={(member) => member.accountId}
                empty={<p>{t('admin-platform:members_empty')}</p>}
              />
            </Card>
            {invites.length ? (
              <Card title={t('admin-platform:invites_title')} padding="none">
                <DataTable
                  caption={t('admin-platform:invites_title')}
                  columns={inviteColumns}
                  rows={invites}
                  rowKey={(invite) => invite.id}
                />
              </Card>
            ) : null}
            {!hasManager ? (
              <Card
                title={t('admin-platform:recover_title')}
                description={t('admin-platform:recover_help')}
              >
                <form
                  className="adm-form"
                  onSubmit={(event) => {
                    event.preventDefault();
                    void change(async () => {
                      await recoverOrganizationManager(organizationId, replacement.trim());
                      setReplacement('');
                      return t('admin-platform:recover_done');
                    });
                  }}
                >
                  <Field label={t('admin-platform:recover_email')}>
                    <TextInput
                      type="email"
                      required
                      maxLength={254}
                      value={replacement}
                      onChange={(event) => setReplacement(event.target.value)}
                    />
                  </Field>
                  <div>
                    <Button type="submit" disabled={busy}>
                      {t('admin-platform:recover_submit')}
                    </Button>
                  </div>
                </form>
              </Card>
            ) : null}
          </>
        ) : null}

        {tab === 'sessions' ? (
          <Card
            title={t('admin-platform:org_tab_sessions')}
            description={t('admin-platform:sessions_help')}
            padding="none"
          >
            <DataTable
              caption={t('admin-platform:org_tab_sessions')}
              columns={sessionColumns}
              rows={sessions}
              rowKey={(session) => session.id}
              empty={<p>{t('admin-platform:sessions_empty')}</p>}
            />
          </Card>
        ) : null}

        {tab === 'settings' ? (
          <Card
            title={t('admin-platform:sales_title')}
            description={t('admin-platform:sales_description')}
          >
            {permission === 'error' ? (
              <div role="alert">
                <EmptyState title={t('admin-platform:sales_error')} />
              </div>
            ) : !permission ? (
              <p role="status">{t('admin-platform:loading')}</p>
            ) : (
              <div className="adm-form">
                <label className="adm-switch">
                  <input
                    type="checkbox"
                    role="switch"
                    checked={permission.enabled}
                    disabled={busy}
                    onChange={(event) => setSalesChange(event.target.checked)}
                  />
                  <span>
                    <strong>{t('admin-platform:sales_toggle')}</strong>
                    <span className="adm-muted adm-block">
                      {t(
                        permission.enabled
                          ? 'admin-platform:sales_onHint'
                          : 'admin-platform:sales_offHint',
                      )}
                    </span>
                  </span>
                </label>
                {permission.effective && !permission.enabled ? (
                  <Callout tone="info" title={t('admin-platform:sales_effective')} />
                ) : null}
                {permission.updatedAt ? (
                  <p className="adm-muted">
                    {t('admin-platform:sales_updated', {
                      name: permission.updatedBy ?? t('admin-platform:unknownPerson'),
                      date: formatAdminDateTime(permission.updatedAt),
                    })}
                  </p>
                ) : null}
              </div>
            )}
          </Card>
        ) : null}
      </div>

      {salesChange !== null ? (
        <ConfirmDialog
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
        <ConfirmDialog
          title={t(locking.active ? 'admin-platform:lock_title' : 'admin-platform:unlock_title', {
            name: locking.fullName,
          })}
          description={t(
            locking.active ? 'admin-platform:lock_body' : 'admin-platform:unlock_body',
            { name: locking.fullName },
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
        <ConfirmDialog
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
          <Field label={t('admin-platform:migrate_email')}>
            <TextInput
              type="email"
              value={workEmail}
              onChange={(event) => setWorkEmail(event.target.value)}
            />
          </Field>
        </ConfirmDialog>
      ) : null}
    </Page>
  );
}
