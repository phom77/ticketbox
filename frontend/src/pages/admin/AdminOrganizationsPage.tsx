import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { getOrganizationStats, type OrganizationStats } from '../../api/management/insights';
import {
  createPartnerLink,
  getApprovedOrganizations,
  getOrganizerApplications,
  type ApprovedOrganization,
  type OrganizerApplication,
} from '../../api/organizations';
import { ActionMenu } from '../../components/admin/ActionMenu';
import { AdminPageHeader } from '../../components/admin/AdminPageHeader';
import { DataTable, type DataTableColumn } from '../../components/admin/DataTable';
import { FilterBar } from '../../components/admin/FilterBar';
import { StatusBadge } from '../../components/admin/StatusBadge';
import { useToast } from '../../components/feedback/toast-context';
import { currency, numberFormatter } from '../../data/formatters';
import { formatAdminDate } from '../../features/format/adminDateTime';
import { OrganizationApplications } from './OrganizationApplications';
import { PlatformTabs } from './platform/PlatformTabs';
import './platform/platform.css';

const integer = numberFormatter();

function normalize(value: string) {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

/** Organization directory with live figures, and the applications waiting for a decision. */
export function AdminOrganizationsPage() {
  const { t } = useTranslation();
  const toast = useToast();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') === 'applications' ? 'applications' : 'organizations';
  const [organizations, setOrganizations] = useState<ApprovedOrganization[]>([]);
  const [applications, setApplications] = useState<OrganizerApplication[]>([]);
  const [stats, setStats] = useState<Map<string, OrganizationStats>>(new Map());
  const [statsFailed, setStatsFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [revision, setRevision] = useState(0);
  const [query, setQuery] = useState('');
  const [link, setLink] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    void Promise.all([
      getApprovedOrganizations(controller.signal),
      getOrganizerApplications(controller.signal),
    ])
      .then(([nextOrganizations, nextApplications]) => {
        if (controller.signal.aborted) return;
        setOrganizations(nextOrganizations);
        setApplications(nextApplications);
        setError(false);
      })
      .catch(() => {
        if (!controller.signal.aborted) setError(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    getOrganizationStats(controller.signal)
      .then((rows) => {
        if (controller.signal.aborted) return;
        setStats(new Map(rows.map((row) => [row.organizationId, row])));
        setStatsFailed(false);
      })
      .catch(() => {
        if (!controller.signal.aborted) setStatsFailed(true);
      });
    return () => controller.abort();
  }, [revision]);

  const matches = useMemo(() => {
    const term = normalize(query.trim());
    const sorted = [...organizations].sort((a, b) => a.name.localeCompare(b.name));
    return term ? sorted.filter((item) => normalize(item.name).includes(term)) : sorted;
  }, [organizations, query]);
  const waiting = applications.filter((item) => !item.organizationId).length;

  async function createLink() {
    if (busy) return;
    setBusy(true);
    try {
      const { token } = await createPartnerLink();
      setLink(new URL('/partner/apply#token=' + token, window.location.origin).href);
    } catch (failure) {
      toast.error(
        failure instanceof Error ? failure.message : t('admin-platform:orgs_actionError'),
      );
    } finally {
      setBusy(false);
    }
  }

  const figure = (value: string) => (statsFailed ? '—' : value);
  const columns: DataTableColumn<ApprovedOrganization>[] = [
    {
      key: 'name',
      header: t('admin-platform:orgs_colName'),
      cell: (row) => <strong>{row.name}</strong>,
    },
    {
      key: 'status',
      header: t('admin-platform:orgs_colStatus'),
      cell: (row) =>
        row.status ? (
          <StatusBadge tone={row.status === 'ACTIVE' ? 'success' : 'neutral'}>
            {t(
              row.status === 'ACTIVE'
                ? 'admin-platform:orgs_active'
                : 'admin-platform:orgs_inactive',
            )}
          </StatusBadge>
        ) : (
          '—'
        ),
    },
    {
      key: 'members',
      header: t('admin-platform:orgs_colMembers'),
      align: 'end',
      cell: (row) => (row.memberCount === undefined ? '—' : integer.format(row.memberCount)),
    },
    {
      key: 'live',
      header: t('admin-platform:orgs_colLiveEvents'),
      align: 'end',
      cell: (row) => figure(integer.format(stats.get(row.id)?.liveEvents ?? 0)),
    },
    {
      key: 'sales',
      header: t('admin-platform:orgs_colNetSales'),
      align: 'end',
      cell: (row) => figure(currency.format(stats.get(row.id)?.netSales ?? 0)),
    },
    {
      key: 'joined',
      header: t('admin-platform:orgs_colJoined'),
      cell: (row) => formatAdminDate(row.createdAt),
    },
    {
      key: 'actions',
      header: t('admin-platform:orgs_colActions'),
      hideHeader: true,
      interactive: true,
      align: 'end',
      cell: (row) => (
        <ActionMenu<'workspace' | 'create'>
          variant="overflow"
          label={t('admin-platform:orgs_actions')}
          ariaLabel={t('admin-platform:orgs_actionsFor', { name: row.name })}
          options={[
            { value: 'workspace', label: t('admin-platform:org_openWorkspace') },
            { value: 'create', label: t('admin-platform:org_createEvent') },
          ]}
          onSelect={(action) => {
            const next = new URLSearchParams({ organization: row.id });
            navigate(action === 'workspace' ? '/organizer?' + next : '/admin/events/new?' + next);
          }}
        />
      ),
    },
  ];

  return (
    <>
      <AdminPageHeader
        title={t('admin-platform:orgs_title')}
        description={t('admin-platform:orgs_description')}
        actions={
          <button
            type="button"
            className="admin-primary-action"
            disabled={busy}
            onClick={() => void createLink()}
          >
            {t('admin-platform:link_create')}
          </button>
        }
      />
      {error ? (
        <p role="alert" className="admin-notice error platform-error">
          {t('admin-platform:orgs_loadError')}
          <button
            type="button"
            className="admin-secondary-action ops-compact"
            onClick={() => {
              setLoading(true);
              setRevision((value) => value + 1);
            }}
          >
            {t('admin-platform:retry')}
          </button>
        </p>
      ) : null}
      {link ? (
        <div className="platform-link-box">
          <label>
            {t('admin-platform:link_label')}
            <input readOnly value={link} onFocus={(event) => event.currentTarget.select()} />
          </label>
          <button
            type="button"
            className="admin-secondary-action"
            onClick={() =>
              void navigator.clipboard
                .writeText(link)
                .then(() => toast.success(t('admin-platform:link_copied')))
                .catch(() => toast.error(t('admin-platform:link_copyFailed')))
            }
          >
            {t('admin-platform:link_copy')}
          </button>
        </div>
      ) : null}
      <PlatformTabs
        label={t('admin-platform:orgs_tabs')}
        value={tab}
        onChange={(next) => {
          const nextParams = new URLSearchParams(params);
          if (next === 'applications') nextParams.set('tab', next);
          else nextParams.delete('tab');
          setParams(nextParams, { replace: true });
        }}
        tabs={[
          {
            id: 'organizations',
            label: t('admin-platform:orgs_tabOrganizations'),
            count: loading ? undefined : organizations.length,
          },
          {
            id: 'applications',
            label: t('admin-platform:orgs_tabApplications'),
            count: loading ? undefined : waiting,
          },
        ]}
      >
        {tab === 'applications' ? (
          <OrganizationApplications
            applications={applications}
            loading={loading}
            onChanged={() => setRevision((value) => value + 1)}
          />
        ) : (
          <>
            <FilterBar
              search={{
                value: query,
                onChange: setQuery,
                label: t('admin-platform:orgs_search'),
                placeholder: t('admin-platform:orgs_search'),
              }}
            />
            <DataTable
              caption={t('admin-platform:orgs_tabOrganizations')}
              columns={columns}
              rows={matches}
              rowKey={(row) => row.id}
              getRowHref={(row) => `/admin/organizations/${row.id}`}
              loading={loading}
              filtered={!!query.trim()}
              onClearFilters={() => setQuery('')}
              empty={<p>{t('admin-platform:orgs_empty')}</p>}
              filteredEmpty={<p>{t('admin-platform:orgs_noMatch')}</p>}
            />
          </>
        )}
      </PlatformTabs>
    </>
  );
}
