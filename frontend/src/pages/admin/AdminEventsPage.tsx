import { useMemo } from 'react';
import { Plus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import { getSellThrough } from '../../api/management/insights';
import {
  getOperationsEvents,
  getOperationsReport,
  type OperationsEventRow,
  type OperationsPerformanceRow,
} from '../../api/operations';
import {
  Button,
  ButtonLink,
  DataTable,
  EmptyState,
  FilterBar,
  LifecycleBadge,
  Page,
  PageHeader,
  SalesBadge,
  Thumbnail,
  lifecycleStatuses,
  salesStatuses,
} from '../../components/ui';
import type { FilterChip } from '../../components/ui/FilterBar';
import { WorkspaceSelect } from '../../components/WorkspaceSelect';
import { formatAdminDateTime } from '../../features/format/adminDateTime';
import { SoldMeter } from '../../features/workspace/SoldMeter';
import { useAdminResource } from '../../features/workspace/useAdminResource';
import { useOrganizationNames } from './useOrganizationNames';
import '../../features/workspace/adminDashboardEvents.css';

const PAGE_SIZE = 20;
const FETCH_SIZE = 100;
const MAX_FETCH_PAGES = 5;

type Figures = { sold: number; capacity: number };

/** Events across organizations: lifecycle and sales are filtered here, the rest by the directory. */
export function AdminEventsPage() {
  const { t } = useTranslation('admin-events');
  const [params, setParams] = useSearchParams();
  const query = params.get('q') ?? '';
  const lifecycle = params.get('lifecycle') ?? '';
  const sales = params.get('sales') ?? '';
  const organizationId = params.get('organizationId') ?? '';
  const page = Math.max(0, (parseInt(params.get('page') ?? '', 10) || 1) - 1);
  const organizations = useOrganizationNames();

  const [directory, retry] = useAdminResource(
    async (signal) => {
      const rows: OperationsEventRow[] = [];
      for (let index = 0; index < MAX_FETCH_PAGES; index += 1) {
        const result = await getOperationsEvents(
          'admin',
          { query, organizationId, page: index, size: FETCH_SIZE },
          signal,
        );
        rows.push(...result.content);
        if (index + 1 >= result.totalPages) break;
      }
      return rows;
    },
    JSON.stringify([query, organizationId]),
  );

  const filtered = useMemo(() => {
    if (directory.status !== 'ready') return [];
    return directory.data.filter(
      (row) => (!lifecycle || row.lifecycle === lifecycle) && (!sales || row.sales === sales),
    );
  }, [directory, lifecycle, sales]);
  const lastPage = Math.max(0, Math.ceil(filtered.length / PAGE_SIZE) - 1);
  const current = Math.min(page, lastPage);
  const visible = filtered.slice(current * PAGE_SIZE, (current + 1) * PAGE_SIZE);

  // Sold and capacity belong to the next performance of each event; a failure just leaves dashes.
  const visibleKey = visible.map((row) => row.id).join(',');
  const [figures] = useAdminResource(async (signal) => {
    if (!visible.length) return new Map<string, Figures>();
    const report = await getOperationsReport('admin', { size: FETCH_SIZE }, signal);
    const next = new Map<string, OperationsPerformanceRow>();
    for (const row of report.content) {
      const known = next.get(row.eventId);
      const open = row.lifecycle !== 'ENDED' && row.lifecycle !== 'CANCELLED';
      if (!known || (open && Date.parse(row.startsAt ?? '') < Date.parse(known.startsAt ?? '')))
        next.set(row.eventId, row);
    }
    const byEvent = new Map<string, string>();
    for (const row of visible) {
      const performance = next.get(row.id);
      if (performance) byEvent.set(row.id, performance.id);
    }
    const stock = await getSellThrough([...byEvent.values()], signal).catch(() => []);
    const byPerformance = new Map(stock.map((row) => [row.performanceId, row]));
    const result = new Map<string, Figures>();
    for (const [eventId, performanceId] of byEvent) {
      const row = byPerformance.get(performanceId);
      if (row) result.set(eventId, { sold: row.sold, capacity: row.capacity });
    }
    return result;
  }, visibleKey);

  function change(key: string, value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    next.delete('page');
    setParams(next, { replace: true });
  }
  function clearAll() {
    setParams({}, { replace: true });
  }

  const chips: FilterChip[] = [
    lifecycle && {
      key: 'lifecycle',
      label: t(`lifecycle_${lifecycle}`, { ns: 'admin-ui' }),
      onRemove: () => change('lifecycle', ''),
    },
    sales && {
      key: 'sales',
      label: t(`sales_${sales}`, { ns: 'admin-ui' }),
      onRemove: () => change('sales', ''),
    },
    organizationId && {
      key: 'organization',
      label: organizations.get(organizationId) ?? t('admin-events:events_unknownOrganization'),
      onRemove: () => change('organizationId', ''),
    },
  ].filter((chip): chip is FilterChip => Boolean(chip));
  const isFiltered = chips.length > 0 || Boolean(query);
  const create = (
    <ButtonLink
      variant="primary"
      to="/admin/events/new"
      icon={<Plus size={17} aria-hidden="true" />}
    >
      {t('admin-events:createEvent')}
    </ButtonLink>
  );

  return (
    <Page>
      <PageHeader
        title={t('admin-events:events_title')}
        description={t('admin-events:events_description')}
        actions={create}
      />
      <FilterBar
        search={{
          value: query,
          onChange: (value) => change('q', value.trim()),
          label: t('admin-events:events_search'),
          placeholder: t('admin-events:events_searchPlaceholder'),
        }}
        chips={chips}
        onClearAll={clearAll}
      >
        <WorkspaceSelect
          label={t('admin-events:events_lifecycle')}
          value={lifecycle}
          onChange={(value) => change('lifecycle', value)}
          options={[
            { value: '', label: t('admin-events:events_allLifecycles') },
            ...lifecycleStatuses.map((value) => ({
              value,
              label: t(`lifecycle_${value}`, { ns: 'admin-ui' }),
            })),
          ]}
        />
        <WorkspaceSelect
          label={t('admin-events:events_sales')}
          value={sales}
          onChange={(value) => change('sales', value)}
          options={[
            { value: '', label: t('admin-events:events_allSales') },
            ...salesStatuses.map((value) => ({
              value,
              label: t(`sales_${value}`, { ns: 'admin-ui' }),
            })),
          ]}
        />
        <WorkspaceSelect
          label={t('admin-events:events_organization')}
          value={organizationId}
          onChange={(value) => change('organizationId', value)}
          options={[
            { value: '', label: t('admin-events:events_allOrganizations') },
            ...[...organizations].map(([id, name]) => ({ value: id, label: name })),
          ]}
        />
      </FilterBar>
      {directory.status === 'error' ? (
        <div role="alert">
          <EmptyState
            title={t('admin-events:events_error')}
            action={
              <Button size="sm" onClick={retry}>
                {t('admin-events:state_retry')}
              </Button>
            }
          />
        </div>
      ) : (
        <DataTable
          caption={t('admin-events:events_title')}
          loading={directory.status === 'loading'}
          rows={visible}
          rowKey={(row) => row.id}
          getRowHref={(row) => `/admin/events/${encodeURIComponent(row.id)}`}
          filtered={isFiltered}
          onClearFilters={clearAll}
          empty={
            <>
              <p>{t('admin-events:events_empty')}</p>
              {create}
            </>
          }
          filteredEmpty={<p>{t('admin-events:events_filteredEmpty')}</p>}
          pagination={{
            page: current,
            size: PAGE_SIZE,
            total: filtered.length,
            onPageChange: (next) => {
              const search = new URLSearchParams(params);
              if (next > 0) search.set('page', String(next + 1));
              else search.delete('page');
              setParams(search);
            },
          }}
          columns={[
            {
              key: 'title',
              header: t('admin-events:events_colEvent'),
              cell: (row) => (
                <span className="adm-event-cell">
                  <Thumbnail src={row.posterUrl} alt="" fallback={row.title} />
                  <span>
                    <strong>{row.title}</strong>
                    <span className="adm-muted adm-block">
                      {t('admin-events:events_performanceCount', { count: row.performanceCount })}
                    </span>
                  </span>
                </span>
              ),
            },
            {
              key: 'organization',
              header: t('admin-events:events_organization'),
              cell: (row) =>
                row.organizationId
                  ? (organizations.get(row.organizationId) ??
                    t('admin-events:events_unknownOrganization'))
                  : '—',
            },
            {
              key: 'next',
              header: t('admin-events:events_colNext'),
              mono: true,
              cell: (row) => formatAdminDateTime(row.nextStartsAt),
            },
            {
              key: 'status',
              header: t('admin-events:col_status'),
              cell: (row) => (
                <span className="adm-badges">
                  <LifecycleBadge status={row.lifecycle} />
                  <SalesBadge status={row.sales} />
                </span>
              ),
            },
            {
              key: 'sold',
              header: t('admin-events:col_sold'),
              cell: (row) => {
                const value = figures.status === 'ready' ? figures.data.get(row.id) : undefined;
                return value ? <SoldMeter sold={value.sold} capacity={value.capacity} /> : '—';
              },
            },
          ]}
        />
      )}
    </Page>
  );
}
