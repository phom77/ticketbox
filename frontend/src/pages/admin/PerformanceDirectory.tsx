import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { getSellThrough } from '../../api/management/insights';
import { getOperationsReport, type OperationsPerformanceRow } from '../../api/operations';
import { ActionMenu } from '../../components/admin/ActionMenu';
import { AdminPageHeader } from '../../components/admin/AdminPageHeader';
import { DataTable } from '../../components/admin/DataTable';
import { FilterBar, type FilterChip } from '../../components/admin/FilterBar';
import { LifecycleBadge, SalesBadge } from '../../components/admin/StatusBadge';
import { salesStatuses } from '../../components/admin/statusTones';
import { WorkspaceSelect } from '../../components/WorkspaceSelect';
import { formatAdminDateTime } from '../../features/format/adminDateTime';
import { SoldBar } from './dashboard/AdminSellThrough';
import { indexUrl } from './performanceOperationsShared';
import { useAdminResource } from './useAdminResource';
import './adminEvents.css';

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const windows = { week: 7 * DAY, month: 30 * DAY } as const;
type WindowChoice = 'week' | 'month' | 'all';
type RowAction = 'resume' | 'postpone' | 'cancel' | 'orders';

type Row = { performance: OperationsPerformanceRow; sold?: number; capacity?: number };

/** Live operations: performances happening now and soon, with the actions an operator needs. */
export function PerformanceDirectory() {
  const { t } = useTranslation('admin-events');
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const query = (params.get('q') ?? '').slice(0, 200);
  const sales = params.get('sales') ?? '';
  const choice: WindowChoice =
    params.get('window') === 'month' ? 'month' : params.get('window') === 'all' ? 'all' : 'week';

  const [resource, retry] = useAdminResource(async (signal): Promise<Row[]> => {
    const now = Date.now();
    const range =
      choice === 'all'
        ? {}
        : {
            // Include shows that started a few hours ago and are still running.
            from: new Date(now - 6 * HOUR).toISOString(),
            to: new Date(now + windows[choice]).toISOString(),
          };
    const page = await getOperationsReport(
      'admin',
      { ...range, asOf: new Date(now).toISOString(), size: 100 },
      signal,
    );
    const stock = new Map(
      page.content.length
        ? (
            await getSellThrough(
              page.content.map((row) => row.id),
              signal,
            ).catch(() => [])
          ).map((row) => [row.performanceId, row])
        : [],
    );
    return page.content.map((performance) => ({
      performance,
      sold: stock.get(performance.id)?.sold,
      capacity: stock.get(performance.id)?.capacity,
    }));
  }, choice);

  const rows = useMemo(() => {
    if (resource.status !== 'ready') return [];
    const needle = query.trim().toLocaleLowerCase();
    return resource.data.filter(
      ({ performance }) =>
        (!sales || performance.sales === sales) &&
        (!needle ||
          [performance.title, performance.venueName, performance.spaceName]
            .filter(Boolean)
            .some((value) => value!.toLocaleLowerCase().includes(needle))),
    );
  }, [resource, query, sales]);

  function change(key: string, value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  }

  function act(performance: OperationsPerformanceRow, action: RowAction) {
    if (action === 'orders')
      navigate('/admin/orders?' + new URLSearchParams({ concertId: performance.id }));
    else navigate(indexUrl(query, 0, performance.id) + '&action=' + action);
  }

  function menuOptions(performance: OperationsPerformanceRow) {
    const options: { value: RowAction; label: string }[] = [];
    if (performance.salesSuspended)
      options.push({ value: 'resume', label: t('admin-events:live_resume') });
    if (performance.lifecycle !== 'ENDED' && performance.lifecycle !== 'CANCELLED') {
      options.push({ value: 'postpone', label: t('admin-events:live_postpone') });
      options.push({ value: 'cancel', label: t('admin-events:live_cancel') });
    }
    options.push({ value: 'orders', label: t('admin-events:live_orders') });
    return options;
  }

  const chips: FilterChip[] = [
    sales && {
      key: 'sales',
      label: t(`sales_${sales}`, { ns: 'admin-ui' }),
      onRemove: () => change('sales', ''),
    },
  ].filter((chip): chip is FilterChip => Boolean(chip));

  return (
    <>
      <AdminPageHeader
        title={t('admin-events:live_title')}
        description={t('admin-events:live_description')}
      />
      <FilterBar
        search={{
          value: query,
          onChange: (value) => change('q', value.trim()),
          label: t('admin-events:live_search'),
          placeholder: t('admin-events:live_searchPlaceholder'),
        }}
        chips={chips}
        onClearAll={() => setParams({}, { replace: true })}
      >
        <WorkspaceSelect
          label={t('admin-events:live_window')}
          value={choice}
          onChange={(value) => change('window', value === 'week' ? '' : value)}
          options={[
            { value: 'week', label: t('admin-events:live_window_week') },
            { value: 'month', label: t('admin-events:live_window_month') },
            { value: 'all', label: t('admin-events:live_window_all') },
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
      </FilterBar>
      {resource.status === 'error' ? (
        <div className="adm-inline-error">
          <p role="alert">{t('admin-events:live_error')}</p>
          <button type="button" className="admin-secondary-action ops-compact" onClick={retry}>
            {t('admin-events:state_retry')}
          </button>
        </div>
      ) : (
        <DataTable
          caption={t('admin-events:live_title')}
          loading={resource.status === 'loading'}
          rows={rows}
          rowKey={({ performance }) => performance.id}
          getRowHref={({ performance }) => indexUrl(query, 0, performance.id)}
          filtered={Boolean(query || sales)}
          onClearFilters={() => setParams({}, { replace: true })}
          empty={<p>{t(choice === 'all' ? 'live_empty_all' : 'live_empty')}</p>}
          filteredEmpty={<p>{t('admin-events:live_filteredEmpty')}</p>}
          columns={[
            {
              key: 'event',
              header: t('admin-events:col_event'),
              cell: ({ performance }) => performance.title,
            },
            {
              key: 'venue',
              header: t('admin-events:col_venue'),
              cell: ({ performance }) =>
                [performance.venueName, performance.spaceName].filter(Boolean).join(' · ') || '—',
            },
            {
              key: 'start',
              header: t('admin-events:col_start'),
              cell: ({ performance }) => formatAdminDateTime(performance.startsAt),
            },
            {
              key: 'status',
              header: t('admin-events:col_status'),
              cell: ({ performance }) => (
                <span className="admin-badge-row">
                  <LifecycleBadge status={performance.lifecycle} />
                  <SalesBadge status={performance.sales} />
                </span>
              ),
            },
            {
              key: 'sold',
              header: t('admin-events:col_sold'),
              cell: ({ sold, capacity }) =>
                sold === undefined || capacity === undefined ? (
                  '—'
                ) : (
                  <SoldBar sold={sold} capacity={capacity} />
                ),
            },
            {
              key: 'actions',
              header: t('admin-events:live_actions'),
              hideHeader: true,
              interactive: true,
              cardLabel: '',
              cell: ({ performance }) => (
                <ActionMenu<RowAction>
                  variant="overflow"
                  label={t('admin-events:live_actions')}
                  ariaLabel={t('admin-events:live_actionsFor', { title: performance.title })}
                  options={menuOptions(performance)}
                  onSelect={(action) => act(performance, action)}
                />
              ),
            },
          ]}
        />
      )}
    </>
  );
}
