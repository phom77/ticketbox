import { CalendarDays, Download } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import {
  exportOrganizerOrders,
  getOrganizerOrderPage,
  searchAdminOrders,
  type AdminOrderPage,
  type OrganizerOrderFilters,
} from '../../../api/admin';
import { isRequestCanceled } from '../../../api/client';
import type { Order, OrderStatus } from '../../../api/orders';
import { getSalesSummary, type SalesSummary } from '../../../api/sales';
import { EventPerformancePicker } from '../../../components/admin/EventPerformancePicker';
import { useToast } from '../../../components/feedback/toast-context';
import { WorkspaceSelect } from '../../../components/WorkspaceSelect';
import {
  Button,
  Callout,
  Card,
  DataTable,
  DateRangePopover,
  FilterBar,
  formatDateRange,
  Mono,
  Page,
  PageHeader,
  StatTile,
  type DataTableColumn,
  type FilterChip,
} from '../../../components/ui';
import { formatMoney } from '../../../data/formatters';
import { useOrganization } from '../../../features/organizations/OrganizationProvider';
import { CurrencyNote } from '../../../features/reporting/CurrencyNote';
import { useDisplayMoney } from '../../../features/reporting/useDisplayMoney';
import { formatAdminDateTime } from '../../../features/format/adminDateTime';
import { periodError } from '../../../features/reporting/salesPeriod';
import { OrderStatusBadge } from '../../../features/orders/orderLabels';
import { orderStatuses } from '../../../features/orders/orderStatuses';
import { saveFile } from '../../../features/orders/saveFile';
import '../../../features/orders/adminOrdersLayout.css';

const PAGE_SIZE = 20;
const EXPORT_LIMIT = 10000;
const lookups = ['reference', 'buyerEmail', 'transactionRef'] as const;
type Lookup = (typeof lookups)[number];

/** The organization's orders: search, event and date filters, CSV export and pages. Rows open the order page. */
export function OrganizerOrderList() {
  const { t } = useTranslation();
  const toast = useToast();
  // The event list behind the picker belongs to the Events permission; Finance members only see their orders.
  const canPickEvent = Boolean(useOrganization()?.selected?.grants.includes('EVENTS'));
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const by = (lookups as readonly string[]).includes(params.get('by') ?? '')
    ? (params.get('by') as Lookup)
    : 'reference';
  const concertId = params.get('concertId') ?? '';
  const status = params.get('status') ?? '';
  const from = params.get('from') ?? '';
  const to = params.get('to') ?? '';
  const page = Math.max(0, Number(params.get('page')) || 0);
  const [result, setResult] = useState<AdminOrderPage | null>(null);
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);
  const [exporting, setExporting] = useState(false);
  const [picking, setPicking] = useState(false);
  const [summary, setSummary] = useState<SalesSummary | null>(null);
  const periodRef = useRef<HTMLDivElement>(null);
  const text = q.trim();
  const exactLookup = Boolean(text) && by !== 'reference';
  const hasPeriod = Boolean(from && to);

  function update(patch: Record<string, string | undefined>) {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(patch)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    if (!('page' in patch)) next.delete('page');
    setParams(next, { replace: true });
  }

  function filters(): OrganizerOrderFilters {
    return {
      concertId: concertId || undefined,
      status: (status || undefined) as OrderStatus | undefined,
      from: from || undefined,
      to: to || undefined,
      q: text && by === 'reference' ? text : undefined,
    };
  }

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    setLoading(true);
    setFailed(false);
    const request: Promise<AdminOrderPage> = exactLookup
      ? searchAdminOrders(
          { field: by === 'buyerEmail' ? 'buyerEmail' : 'transactionRef', value: text },
          { page, size: PAGE_SIZE, concertId: concertId || undefined },
          'organizer',
          signal,
        )
      : getOrganizerOrderPage(filters(), page, PAGE_SIZE, signal);
    request
      .then((loaded) => {
        if (!signal.aborted) setResult(loaded);
      })
      .catch((error: unknown) => {
        if (!signal.aborted && !isRequestCanceled(error)) setFailed(true);
      })
      .finally(() => {
        if (!signal.aborted) setLoading(false);
      });
    return () => controller.abort();
    // filters() reads the same URL values listed here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, by, concertId, status, from, to, page, attempt]);

  // Period figures for the same event and dates (money only with FINANCE, which this page needs).
  useEffect(() => {
    setSummary(null);
    if (!hasPeriod || periodError(from, to)) return;
    const controller = new AbortController();
    getSalesSummary({ performanceId: concertId || undefined, from, to }, controller.signal)
      .then((loaded) => {
        if (!controller.signal.aborted) setSummary(loaded);
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, [concertId, from, to, hasPeriod]);

  async function exportCsv() {
    if (exporting) return;
    setExporting(true);
    try {
      const file = await exportOrganizerOrders(filters());
      saveFile(file.blob, file.filename);
      toast.success(
        file.truncated
          ? t('organizer:orders_exportTruncated', { count: EXPORT_LIMIT })
          : t('organizer:orders_exportDone'),
      );
    } catch {
      toast.error(t('organizer:orders_exportFailed'));
    } finally {
      setExporting(false);
    }
  }

  const filtered = Boolean(q || concertId || status || from || to);
  const listState = params.toString();
  const clearAll = () => setParams(new URLSearchParams(), { replace: true });
  const chips: FilterChip[] = [
    status && {
      key: 'status',
      label: t(`admin-orders:status_${status}`, { defaultValue: status }),
      onRemove: () => update({ status: undefined }),
    },
    concertId && {
      key: 'concertId',
      label: t('admin-orders:chipPerformance'),
      onRemove: () => update({ concertId: undefined }),
    },
    hasPeriod && {
      key: 'period',
      label: formatDateRange({ from, to }),
      onRemove: () => update({ from: undefined, to: undefined }),
    },
  ].filter((chip): chip is FilterChip => Boolean(chip));

  const columns: DataTableColumn<Order>[] = [
    {
      key: 'reference',
      header: t('admin-orders:colReference'),
      cell: (order) => <Mono>{order.referenceCode ?? '—'}</Mono>,
    },
    {
      key: 'event',
      header: t('admin-orders:colEvent'),
      cell: (order) => (
        <span className="admin-orders-event">
          <span>{order.concertTitle}</span>
          {order.performanceStartsAt ? (
            <small>{formatAdminDateTime(order.performanceStartsAt)}</small>
          ) : null}
        </span>
      ),
    },
    {
      key: 'status',
      header: t('admin-orders:colStatus'),
      cell: (order) => <OrderStatusBadge status={order.status} />,
    },
    {
      key: 'total',
      header: t('admin-orders:colTotal'),
      numeric: true,
      cell: (order) => formatMoney(order.totalAmount, order.currency ?? 'VND'),
    },
    {
      key: 'created',
      header: t('admin-orders:colCreated'),
      mono: true,
      cell: (order) => formatAdminDateTime(order.createdAt),
    },
  ];

  const display = useDisplayMoney();
  const money = (amount?: number) => (amount === undefined ? null : display.format(amount));

  return (
    <Page>
      <PageHeader
        title={t('shared:operationsLayout_donHangVe')}
        description={t('organizer:orders_description')}
        actions={
          <Button
            variant="primary"
            icon={<Download size={16} aria-hidden="true" />}
            loading={exporting}
            disabled={exactLookup}
            onClick={() => void exportCsv()}
          >
            {t('organizer:orders_exportCsv')}
          </Button>
        }
      />
      {exactLookup ? <Callout tone="info" title={t('organizer:orders_lookupNote')} /> : null}
      <FilterBar
        search={{
          value: q,
          onChange: (value) => update({ q: value.trim() || undefined }),
          label: t('organizer:orders_searchLabel'),
          placeholder: t(`organizer:orders_searchPlaceholder_${by}`),
        }}
        chips={chips}
        onClearAll={clearAll}
      >
        <div className="admin-orders-filter">
          <WorkspaceSelect
            label={t('organizer:orders_searchBy')}
            value={by}
            onChange={(value) => update({ by: value === 'reference' ? undefined : value })}
            options={lookups.map((value) => ({
              value,
              label: t(`organizer:orders_searchBy_${value}`),
            }))}
          />
        </div>
        {canPickEvent ? (
          <EventPerformancePicker
            scope="organizer"
            value={concertId}
            onChange={(value) => update({ concertId: value || undefined })}
          />
        ) : null}
        <div className="admin-orders-filter">
          <WorkspaceSelect
            label={t('admin-orders:filterStatus')}
            value={status}
            onChange={(value) => update({ status: value || undefined })}
            options={[
              { value: '', label: t('admin-orders:allStatuses') },
              ...orderStatuses.map((value) => ({
                value,
                label: t(`admin-orders:status_${value}`),
              })),
            ]}
          />
        </div>
        <div ref={periodRef} className="admin-orders-filter">
          <Button
            icon={<CalendarDays size={16} aria-hidden="true" />}
            aria-haspopup="dialog"
            aria-expanded={picking}
            onClick={() => setPicking(true)}
          >
            {hasPeriod ? formatDateRange({ from, to }) : t('organizer:orders_createdDate')}
          </Button>
        </div>
        <DateRangePopover
          open={picking}
          anchorRef={periodRef}
          value={{ from: from || to, to: to || from }}
          validate={(range) =>
            periodError(range.from, range.to) ? t('organizer:orders_periodInvalid') : undefined
          }
          onApply={(range) => {
            setPicking(false);
            update(range);
          }}
          onCancel={() => setPicking(false)}
        />
      </FilterBar>

      {summary && summary.netSales !== undefined ? (
        <Card
          title={t('organizer:orders_periodTitle', { period: formatDateRange({ from, to }) })}
          description={t('organizer:orders_periodNote')}
        >
          <div className="admin-orders-stats">
            <StatTile label={t('organizer:orders_statOrders')} value={summary.orders} />
            <StatTile label={t('organizer:orders_statTickets')} value={summary.netTickets} />
            <StatTile label={t('organizer:orders_statGross')} value={money(summary.grossSales)} />
            <StatTile label={t('organizer:orders_statRefunds')} value={money(summary.refunds)} />
            <StatTile label={t('organizer:orders_statNet')} value={money(summary.netSales)} />
          </div>
          <CurrencyNote display={display} />
        </Card>
      ) : null}

      {failed ? (
        <Callout
          tone="danger"
          role="alert"
          title={t('admin-orders:loadFailed')}
          actions={
            <Button size="sm" onClick={() => setAttempt((value) => value + 1)}>
              {t('admin-orders:retry')}
            </Button>
          }
        />
      ) : (
        <DataTable<Order>
          caption={t('shared:operationsLayout_donHangVe')}
          columns={columns}
          rows={result?.content ?? []}
          rowKey={(order) => order.id}
          getRowHref={(order) =>
            `/organizer/orders/${order.id}${listState ? `?list=${encodeURIComponent(listState)}` : ''}`
          }
          loading={loading}
          filtered={filtered}
          empty={<p>{t('admin-orders:empty')}</p>}
          filteredEmpty={<p>{t('admin-orders:filteredEmpty')}</p>}
          onClearFilters={clearAll}
          pagination={
            result
              ? {
                  page: result.page,
                  size: result.size,
                  total: result.totalElements,
                  onPageChange: (next) => update({ page: next ? String(next) : undefined }),
                }
              : undefined
          }
        />
      )}
    </Page>
  );
}
