import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { getSellThrough } from '../../api/management/insights';
import { getOperationsReport, type OperationsPerformanceRow } from '../../api/operations';
import {
  getSalesStateAsSupport,
  pauseSalesAsSupport,
  resumeSalesAsSupport,
} from '../../api/performanceScheduling';
import { AdminConfirmDialog } from '../../components/admin/AdminConfirmDialog';
import { useToast } from '../../components/feedback/toast-context';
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
type WindowChoice = 'week' | 'month' | 'recent' | 'all';
type RowAction = 'pause' | 'resume' | 'postpone' | 'cancel' | 'orders';
type Dialog =
  | { kind: 'pause'; row: OperationsPerformanceRow }
  | { kind: 'resume'; row: OperationsPerformanceRow; pauseId: string };

type Row = { performance: OperationsPerformanceRow; sold?: number; capacity?: number };

/** Live operations: performances happening now and soon, with the actions an operator needs. */
export function PerformanceDirectory() {
  const { t } = useTranslation('admin-events');
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const query = (params.get('q') ?? '').slice(0, 200);
  const sales = params.get('sales') ?? '';
  const choice: WindowChoice =
    params.get('window') === 'month'
      ? 'month'
      : params.get('window') === 'recent'
        ? 'recent'
        : params.get('window') === 'all'
          ? 'all'
          : 'week';
  const toast = useToast();
  const [dialog, setDialog] = useState<Dialog>();
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [actionId, setActionId] = useState(() => crypto.randomUUID());

  const [resource, retry] = useAdminResource(async (signal): Promise<Row[]> => {
    const now = Date.now();
    const range =
      choice === 'all'
        ? {}
        : choice === 'recent'
          ? { from: new Date(now - 7 * DAY).toISOString(), to: new Date(now).toISOString() }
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
        // Ended performances belong to the "Recently ended" and "All" windows, not to what is live or next.
        (choice === 'all' || (choice === 'recent') === (performance.lifecycle === 'ENDED')) &&
        (!sales || performance.sales === sales) &&
        (!needle ||
          [performance.title, performance.venueName, performance.spaceName]
            .filter(Boolean)
            .some((value) => value!.toLocaleLowerCase().includes(needle))),
    );
  }, [resource, query, sales, choice]);

  function change(key: string, value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  }

  async function act(performance: OperationsPerformanceRow, action: RowAction) {
    if (action === 'pause') {
      setReason('');
      setDialog({ kind: 'pause', row: performance });
    } else if (action === 'resume' && performance.organizationId) {
      // An organizer pause is resumed here; a platform disruption keeps its own resume flow.
      try {
        const state = await getSalesStateAsSupport(performance.id, performance.organizationId);
        const pause = state.pause;
        if (
          pause &&
          !['RESUMED', 'SUPERSEDED'].includes(pause.state) &&
          pause.state !== 'RESUMING' &&
          !state.disruption
        ) {
          setDialog({ kind: 'resume', row: performance, pauseId: pause.id });
          return;
        }
      } catch {
        // Fall through to the operation page, which explains the state.
      }
      navigate(indexUrl(query, 0, performance.id) + '&action=resume');
    } else if (action === 'orders')
      navigate('/admin/orders?' + new URLSearchParams({ concertId: performance.id }));
    else navigate(indexUrl(query, 0, performance.id) + '&action=' + action);
  }

  function menuOptions(performance: OperationsPerformanceRow) {
    const options: { value: RowAction; label: string }[] = [];
    const open = performance.lifecycle !== 'ENDED' && performance.lifecycle !== 'CANCELLED';
    if (performance.salesSuspended)
      options.push({ value: 'resume', label: t('admin-events:live_resume') });
    else if (open && performance.organizationId && performance.sales !== 'NOT_ON_SALE')
      options.push({ value: 'pause', label: t('admin-events:live_pause') });
    if (performance.lifecycle !== 'ENDED' && performance.lifecycle !== 'CANCELLED') {
      options.push({ value: 'postpone', label: t('admin-events:live_postpone') });
      options.push({ value: 'cancel', label: t('admin-events:live_cancel') });
    }
    options.push({ value: 'orders', label: t('admin-events:live_orders') });
    return options;
  }

  async function confirmDialog() {
    if (!dialog || !dialog.row.organizationId) return;
    setBusy(true);
    try {
      if (dialog.kind === 'pause')
        await pauseSalesAsSupport(
          dialog.row.id,
          dialog.row.organizationId,
          actionId,
          reason.trim(),
        );
      else await resumeSalesAsSupport(dialog.row.id, dialog.row.organizationId, dialog.pauseId);
      toast.success(
        t(
          dialog.kind === 'pause'
            ? 'admin-events:live_pause_done'
            : 'admin-events:live_resume_done',
        ),
      );
      setDialog(undefined);
      setActionId(crypto.randomUUID());
      retry();
    } catch (failure) {
      toast.error(
        failure instanceof Error ? failure.message : t('admin-events:live_action_failed'),
      );
    } finally {
      setBusy(false);
    }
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
            { value: 'recent', label: t('admin-events:live_window_recent') },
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
          empty={
            <p>
              {t(
                choice === 'all'
                  ? 'admin-events:live_empty_all'
                  : choice === 'recent'
                    ? 'admin-events:live_empty_recent'
                    : 'admin-events:live_empty',
              )}
            </p>
          }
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
              cell: ({ performance }) => (
                <span className="adm-nowrap">{formatAdminDateTime(performance.startsAt)}</span>
              ),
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
      {dialog ? (
        <AdminConfirmDialog
          title={t(
            dialog.kind === 'pause'
              ? 'admin-events:live_pause_title'
              : 'admin-events:live_resume_title',
          )}
          description={t(
            dialog.kind === 'pause'
              ? 'admin-events:live_pause_help'
              : 'admin-events:live_resume_help',
            {
              title: dialog.row.title,
            },
          )}
          confirmLabel={t(
            dialog.kind === 'pause'
              ? 'admin-events:live_pause_confirm'
              : 'admin-events:live_resume_confirm',
          )}
          cancelLabel={t('admin-events:live_cancel_dialog')}
          destructive={false}
          loading={busy}
          confirmDisabled={dialog.kind === 'pause' && !reason.trim()}
          onClose={() => setDialog(undefined)}
          onConfirm={() => void confirmDialog()}
        >
          {dialog.kind === 'pause' ? (
            <label className="adm-dialog-field">
              <span>{t('admin-events:live_pause_reason')}</span>
              <textarea
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                maxLength={500}
                rows={3}
                required
              />
            </label>
          ) : null}
        </AdminConfirmDialog>
      ) : null}
    </>
  );
}
