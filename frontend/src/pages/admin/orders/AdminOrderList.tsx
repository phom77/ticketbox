import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router-dom';
import {
  getAdminOrderPage,
  getAdminUsers,
  type AdminOrderFilters,
  type AdminOrderPage,
} from '../../../api/admin';
import { isRequestCanceled } from '../../../api/client';
import type { Order, OrderStatus, PaymentProvider } from '../../../api/orders';
import { WorkspaceSelect } from '../../../components/WorkspaceSelect';
import { AdminPageHeader } from '../../../components/admin/AdminPageHeader';
import { DataTable, type DataTableColumn } from '../../../components/admin/DataTable';
import { EventPerformancePicker } from '../../../components/admin/EventPerformancePicker';
import { FilterBar, type FilterChip } from '../../../components/admin/FilterBar';
import { DateTimePicker } from '../../../components/date/DateTimePicker';
import { currency } from '../../../data/formatters';
import { paymentProviderLabel } from '../../../features/format/adminLabels';
import { formatAdminDateTime } from '../../../features/format/adminDateTime';
import { OrderStatusBadge } from './orderLabels';
import { orderStatuses } from './orderStatuses';
import { classifySearch } from './searchKind';
import './AdminOrders.css';

const PAGE_SIZE = 20;
const providers: PaymentProvider[] = ['MOCK', 'MOMO', 'VNPAY'];

const digits = (value: string | null | undefined) => (value ?? '').replace(/\D/g, '');

type AccountIssue = 'none' | 'many' | null;

/** Platform orders: search, filters, pages. Rows open the order page and carry the list filters. */
export function AdminOrderList() {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const concertId = params.get('concertId') ?? '';
  const status = params.get('status') ?? '';
  const provider = params.get('provider') ?? '';
  const from = params.get('from') ?? '';
  const to = params.get('to') ?? '';
  const page = Math.max(0, Number(params.get('page')) || 0);
  const [result, setResult] = useState<AdminOrderPage | null>(null);
  const [issue, setIssue] = useState<AccountIssue>(null);
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);

  function update(patch: Record<string, string | undefined>) {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(patch)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    if (!('page' in patch)) next.delete('page');
    setParams(next, { replace: true });
  }

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    setLoading(true);
    setFailed(false);
    setIssue(null);
    async function load() {
      const text = q.trim();
      const filters: AdminOrderFilters = {
        concertId: concertId || undefined,
        status: (status || undefined) as OrderStatus | undefined,
        provider: (provider || undefined) as PaymentProvider | undefined,
        from: from || undefined,
        to: to || undefined,
      };
      const kind = text ? classifySearch(text) : 'reference';
      if (text && kind !== 'reference') {
        const users = await getAdminUsers(0, 10, signal, { q: text });
        const exact = users.content.filter((user) =>
          kind === 'email'
            ? user.email.toLowerCase() === text.toLowerCase()
            : digits(user.phone) === digits(text),
        );
        const matches = exact.length ? exact : users.content;
        if (matches.length !== 1) {
          if (signal.aborted) return;
          setResult(null);
          setIssue(matches.length ? 'many' : 'none');
          return;
        }
        filters.buyerId = matches[0].id;
      } else if (text) {
        filters.q = text;
      }
      const loaded = await getAdminOrderPage(filters, page, PAGE_SIZE, signal);
      if (!signal.aborted) setResult(loaded);
    }
    load()
      .catch((error: unknown) => {
        if (!signal.aborted && !isRequestCanceled(error)) setFailed(true);
      })
      .finally(() => {
        if (!signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [q, concertId, status, provider, from, to, page, attempt]);

  const filtered = Boolean(q || concertId || status || provider || from || to);
  const listState = params.toString();
  const chips: FilterChip[] = [
    status && {
      key: 'status',
      label: t(`admin-orders:status_${status}`, { defaultValue: status }),
      onRemove: () => update({ status: undefined }),
    },
    provider && {
      key: 'provider',
      label: paymentProviderLabel(provider),
      onRemove: () => update({ provider: undefined }),
    },
    concertId && {
      key: 'concertId',
      label: t('admin-orders:chipPerformance'),
      onRemove: () => update({ concertId: undefined }),
    },
    from && {
      key: 'from',
      label: t('admin-orders:chipFrom', { date: from }),
      onRemove: () => update({ from: undefined }),
    },
    to && {
      key: 'to',
      label: t('admin-orders:chipTo', { date: to }),
      onRemove: () => update({ to: undefined }),
    },
  ].filter((chip): chip is FilterChip => Boolean(chip));

  const columns: DataTableColumn<Order>[] = [
    {
      key: 'reference',
      header: t('admin-orders:colReference'),
      cell: (order) => <strong>{order.referenceCode ?? '—'}</strong>,
    },
    {
      key: 'event',
      header: t('admin-orders:colEvent'),
      cell: (order) => (
        <>
          <span className="admin-table-primary">{order.concertTitle}</span>
          {order.performanceStartsAt ? (
            <span className="admin-table-secondary">
              {formatAdminDateTime(order.performanceStartsAt)}
            </span>
          ) : null}
        </>
      ),
    },
    {
      key: 'status',
      header: t('admin-orders:colStatus'),
      cell: (order) => <OrderStatusBadge status={order.status} />,
    },
    {
      key: 'provider',
      header: t('admin-orders:colProvider'),
      cell: (order) => paymentProviderLabel(order.provider),
    },
    {
      key: 'total',
      header: t('admin-orders:colTotal'),
      align: 'end',
      cell: (order) => currency.format(order.totalAmount),
    },
    {
      key: 'created',
      header: t('admin-orders:colCreated'),
      cell: (order) => formatAdminDateTime(order.createdAt),
    },
  ];

  return (
    <>
      <AdminPageHeader
        title={t('admin-orders:listTitle')}
        description={t('admin-orders:listDescription')}
        actions={
          <Link className="admin-secondary-action" to="/admin/orders?support=UNKNOWN_PAYMENT">
            {t('admin-orders:supportLink')}
          </Link>
        }
      />
      <FilterBar
        search={{
          value: q,
          onChange: (value) => update({ q: value.trim() || undefined }),
          label: t('admin-orders:searchLabel'),
          placeholder: t('admin-orders:searchPlaceholder'),
        }}
        chips={chips}
        onClearAll={() => setParams(new URLSearchParams(), { replace: true })}
      >
        <EventPerformancePicker
          scope="admin"
          value={concertId}
          onChange={(value) => update({ concertId: value || undefined })}
        />
        <div className="ops-field ops-field-select">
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
        <div className="ops-field ops-field-select">
          <WorkspaceSelect
            label={t('admin-orders:filterProvider')}
            value={provider}
            onChange={(value) => update({ provider: value || undefined })}
            options={[
              { value: '', label: t('admin-orders:allProviders') },
              ...providers.map((value) => ({ value, label: paymentProviderLabel(value) })),
            ]}
          />
        </div>
        <div className="admin-filter-date">
          <DateTimePicker
            label={t('admin-orders:filterFrom')}
            name="orders-from"
            dateOnly
            value={from ? `${from}T00:00` : ''}
            max={to ? `${to}T00:00` : undefined}
            onChange={(value) => update({ from: value.slice(0, 10) || undefined })}
          />
        </div>
        <div className="admin-filter-date">
          <DateTimePicker
            label={t('admin-orders:filterTo')}
            name="orders-to"
            dateOnly
            value={to ? `${to}T00:00` : ''}
            min={from ? `${from}T00:00` : undefined}
            onChange={(value) => update({ to: value.slice(0, 10) || undefined })}
          />
        </div>
      </FilterBar>

      {failed ? (
        <p className="admin-notice error" role="alert">
          {t('admin-orders:loadFailed')}{' '}
          <button
            type="button"
            className="admin-secondary-action ops-compact"
            onClick={() => setAttempt((value) => value + 1)}
          >
            {t('admin-orders:retry')}
          </button>
        </p>
      ) : (
        <DataTable<Order>
          caption={t('admin-orders:listTitle')}
          columns={columns}
          rows={result?.content ?? []}
          rowKey={(order) => order.id}
          getRowHref={(order) =>
            `/admin/orders/${order.id}${listState ? `?list=${encodeURIComponent(listState)}` : ''}`
          }
          loading={loading}
          filtered={filtered}
          empty={<p>{t('admin-orders:empty')}</p>}
          filteredEmpty={
            <p>
              {issue === 'none'
                ? t('admin-orders:noAccount')
                : issue === 'many'
                  ? t('admin-orders:manyAccounts')
                  : t('admin-orders:filteredEmpty')}
            </p>
          }
          onClearFilters={() => setParams(new URLSearchParams(), { replace: true })}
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
    </>
  );
}
