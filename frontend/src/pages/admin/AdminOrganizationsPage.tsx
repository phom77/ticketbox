import { useEffect, useMemo, useState } from 'react';
import { Link2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import { getOrganizationStats, type OrganizationStats } from '../../api/management/insights';
import {
  createPartnerLink,
  getApprovedOrganizations,
  getOrganizerApplications,
  type ApprovedOrganization,
  type OrganizerApplication,
} from '../../api/organizations';
import {
  Badge,
  Button,
  Card,
  DataTable,
  EmptyState,
  Field,
  FilterBar,
  Menu,
  Page,
  PageHeader,
  Tabs,
  TextInput,
  Thumbnail,
  type DataTableColumn,
} from '../../components/ui';
import { useToast } from '../../components/feedback/toast-context';
import { formatMoney, numberFormatter } from '../../data/formatters';
import { formatAdminDate } from '../../features/format/adminDateTime';
import { OrganizationApplications } from './OrganizationApplications';
import '../../features/workspace/adminDashboardEvents.css';

const integer = numberFormatter();
const TAB_PREFIX = 'organizations';

function normalize(value: string) {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

/** Organization directory with live figures, and the applications waiting for a decision. */
export function AdminOrganizationsPage() {
  const { t } = useTranslation();
  const toast = useToast();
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
      cell: (row) => (
        <span className="adm-event-cell">
          <Thumbnail src={null} alt="" fallback={row.name} />
          <strong>{row.name}</strong>
        </span>
      ),
    },
    {
      key: 'status',
      header: t('admin-platform:orgs_colStatus'),
      cell: (row) =>
        row.status ? (
          <Badge
            tone={row.status === 'ACTIVE' ? 'success' : 'neutral'}
            dot={row.status === 'ACTIVE'}
          >
            {t(
              row.status === 'ACTIVE'
                ? 'admin-platform:orgs_active'
                : 'admin-platform:orgs_inactive',
            )}
          </Badge>
        ) : (
          '—'
        ),
    },
    {
      key: 'members',
      header: t('admin-platform:orgs_colMembers'),
      numeric: true,
      cell: (row) => (row.memberCount === undefined ? '—' : integer.format(row.memberCount)),
    },
    {
      key: 'live',
      header: t('admin-platform:orgs_colLiveEvents'),
      numeric: true,
      cell: (row) => figure(integer.format(stats.get(row.id)?.liveEvents ?? 0)),
    },
    {
      key: 'sales',
      header: t('admin-platform:orgs_colNetSales'),
      numeric: true,
      cell: (row) => figure(formatMoney(stats.get(row.id)?.netSales ?? 0, 'VND')),
    },
    {
      key: 'joined',
      header: t('admin-platform:orgs_colJoined'),
      mono: true,
      cell: (row) => formatAdminDate(row.createdAt),
    },
    {
      key: 'actions',
      header: t('admin-platform:orgs_colActions'),
      hideHeader: true,
      interactive: true,
      align: 'end',
      cell: (row) => {
        const next = new URLSearchParams({ organization: row.id });
        return (
          <Menu<'workspace' | 'create'>
            appearance="overflow"
            label={t('admin-platform:orgs_actions')}
            ariaLabel={t('admin-platform:orgs_actionsFor', { name: row.name })}
            items={[
              {
                value: 'workspace',
                label: t('admin-platform:org_openWorkspace'),
                to: '/organizer?' + next,
              },
              {
                value: 'create',
                label: t('admin-platform:org_createEvent'),
                to: '/admin/events/new?' + next,
              },
            ]}
          />
        );
      },
    },
  ];

  return (
    <Page>
      <PageHeader
        title={t('admin-platform:orgs_title')}
        description={t('admin-platform:orgs_description')}
        actions={
          <Button
            variant="primary"
            loading={busy}
            icon={<Link2 size={17} aria-hidden="true" />}
            onClick={() => void createLink()}
          >
            {t('admin-platform:link_create')}
          </Button>
        }
      />
      {error ? (
        <div role="alert">
          <EmptyState
            title={t('admin-platform:orgs_loadError')}
            action={
              <Button
                size="sm"
                onClick={() => {
                  setLoading(true);
                  setRevision((value) => value + 1);
                }}
              >
                {t('admin-platform:retry')}
              </Button>
            }
          />
        </div>
      ) : null}
      {link ? (
        <Card>
          <Field label={t('admin-platform:link_label')}>
            <TextInput readOnly value={link} onFocus={(event) => event.currentTarget.select()} />
          </Field>
          <div>
            <Button
              onClick={() =>
                void navigator.clipboard
                  .writeText(link)
                  .then(() => toast.success(t('admin-platform:link_copied')))
                  .catch(() => toast.error(t('admin-platform:link_copyFailed')))
              }
            >
              {t('admin-platform:link_copy')}
            </Button>
          </div>
        </Card>
      ) : null}
      <div className="adm-tabs">
        <Tabs
          label={t('admin-platform:orgs_tabs')}
          idPrefix={TAB_PREFIX}
          value={tab}
          onChange={(next) => {
            const nextParams = new URLSearchParams(params);
            if (next === 'applications') nextParams.set('tab', next);
            else nextParams.delete('tab');
            setParams(nextParams, { replace: true });
          }}
          tabs={[
            {
              value: 'organizations',
              label: t('admin-platform:orgs_tabOrganizations'),
              count: loading ? undefined : organizations.length,
            },
            {
              value: 'applications',
              label: t('admin-platform:orgs_tabApplications'),
              count: loading ? undefined : waiting,
              countTone: 'warning',
            },
          ]}
        />
      </div>
      <div
        role="tabpanel"
        id={`${TAB_PREFIX}-${tab}`}
        aria-labelledby={`${TAB_PREFIX}-tab-${tab}`}
        className="adm-tabpanel adm-stack"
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
      </div>
    </Page>
  );
}
