import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ApiClientError, isRequestCanceled } from '../../api/client';
import {
  getSupportQueue,
  retrySupportItem,
  type SupportQueueItem,
  type SupportQueueKind,
  type SupportQueuePage,
} from '../../api/supportQueue';
import { AdminPageHeader } from '../../components/admin/AdminPageHeader';
import { DataTable, type DataTableColumn } from '../../components/admin/DataTable';
import { StatusBadge } from '../../components/admin/StatusBadge';
import type { BadgeTone } from '../../components/admin/statusTones';
import { useToast } from '../../components/feedback/toast-context';
import { formatAdminDateTime } from '../../features/format/adminDateTime';
import { Link } from 'react-router-dom';
import { numberFormatter } from '../../data/formatters';

const kinds: SupportQueueKind[] = [
  'UNKNOWN_PAYMENT',
  'MISSING_TICKETS',
  'PENDING_REFUND',
  'FAILED_EMAIL',
];
const stateTones: Record<string, BadgeTone> = {
  UNKNOWN: 'warning',
  REVIEW_REQUIRED: 'danger',
  SETTLEMENT_PENDING: 'warning',
  SUCCEEDED: 'info',
  RECONCILIATION_REQUIRED: 'danger',
  FAILED: 'danger',
  SKIPPED: 'neutral',
};
const integer = numberFormatter();

/** Support cases: one queue, a kind filter with counts, and rows that open the order page. */
export function OrderSupportQueue({
  initialKind = 'UNKNOWN_PAYMENT',
  onFilterChange,
}: {
  initialKind?: SupportQueueKind;
  onFilterChange?: (kind: SupportQueueKind) => void;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const [kind, setKind] = useState<SupportQueueKind>(initialKind);
  const [page, setPage] = useState(0);
  const [revision, setRevision] = useState(0);
  const [counts, setCounts] = useState<Partial<Record<SupportQueueKind, number>>>({});
  const [result, setResult] = useState<SupportQueuePage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<'denied' | 'failed' | null>(null);
  const [pending, setPending] = useState<string | null>(null);
  const actionIds = useRef(new Map<string, string>());

  useEffect(() => {
    const controller = new AbortController();
    for (const value of kinds) {
      getSupportQueue(value, 0, controller.signal)
        .then((first) => {
          if (!controller.signal.aborted)
            setCounts((current) => ({ ...current, [value]: first.totalElements }));
        })
        .catch(() => undefined);
    }
    return () => controller.abort();
  }, [revision]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    getSupportQueue(kind, page, controller.signal)
      .then((data) => {
        if (controller.signal.aborted) return;
        const last = Math.max(0, data.totalPages - 1);
        if (page > last) {
          setPage(last);
          return;
        }
        setResult(data);
        setLoading(false);
      })
      .catch((failure: unknown) => {
        if (controller.signal.aborted || isRequestCanceled(failure)) return;
        setError(failure instanceof ApiClientError && failure.status === 403 ? 'denied' : 'failed');
        setLoading(false);
      });
    return () => controller.abort();
  }, [kind, page, revision]);

  const choose = useCallback(
    (next: SupportQueueKind) => {
      setKind(next);
      setPage(0);
      setResult(null);
      onFilterChange?.(next);
    },
    [onFilterChange],
  );

  async function retry(item: SupportQueueItem) {
    if (pending || (kind !== 'UNKNOWN_PAYMENT' && kind !== 'FAILED_EMAIL')) return;
    const identity = `${kind}:${item.sourceId}`;
    setPending(identity);
    try {
      const actionId = actionIds.current.get(identity) ?? crypto.randomUUID();
      actionIds.current.set(identity, actionId);
      await retrySupportItem(kind, item, actionId);
      actionIds.current.delete(identity);
      toast.success(t('admin-orders:queueRetryAccepted'));
      setRevision((value) => value + 1);
    } catch (failure) {
      toast.error(
        failure instanceof ApiClientError && failure.status === 403
          ? t('admin-orders:queueRetryDenied')
          : t('admin-orders:queueRetryFailed'),
      );
    } finally {
      setPending(null);
    }
  }

  const retryLabel =
    kind === 'UNKNOWN_PAYMENT'
      ? t('admin-orders:queueRecheck')
      : kind === 'FAILED_EMAIL'
        ? t('admin-orders:queueResend')
        : null;

  const columns: DataTableColumn<SupportQueueItem>[] = [
    {
      key: 'order',
      header: t('admin-orders:colReference'),
      cell: (item) => <strong>{item.referenceCode ?? t('admin-orders:openOrder')}</strong>,
    },
    {
      key: 'state',
      header: t('admin-orders:colProblem'),
      cell: (item) => (
        <StatusBadge tone={stateTones[item.state] ?? 'neutral'}>
          {t(`admin-orders:queueState_${item.state}`, { defaultValue: item.state })}
        </StatusBadge>
      ),
    },
    {
      key: 'updated',
      header: t('admin-orders:colUpdated'),
      cell: (item) => <time dateTime={item.updatedAt}>{formatAdminDateTime(item.updatedAt)}</time>,
    },
    {
      key: 'actions',
      header: t('admin-orders:colActions'),
      hideHeader: true,
      interactive: true,
      align: 'end',
      cell: (item) =>
        retryLabel && item.retryable ? (
          <button
            type="button"
            className="admin-secondary-action ops-compact"
            disabled={pending !== null}
            onClick={() => void retry(item)}
          >
            {pending === `${kind}:${item.sourceId}` ? t('admin-orders:queueSending') : retryLabel}
          </button>
        ) : null,
    },
  ];

  const allClear = kinds.every((value) => counts[value] === 0);

  return (
    <>
      <AdminPageHeader
        title={t('admin-orders:queueTitle')}
        description={t('admin-orders:queueDescription')}
        actions={
          <Link className="admin-secondary-action" to="/admin/orders">
            {t('admin-orders:backToOrders')}
          </Link>
        }
      />
      <div className="ops-segmented" role="group" aria-label={t('admin-orders:queueKind')}>
        {kinds.map((value) => (
          <button
            key={value}
            type="button"
            aria-pressed={kind === value}
            onClick={() => choose(value)}
          >
            {t(`admin-orders:queueKind_${value}`)}
            {counts[value] !== undefined ? ` (${integer.format(counts[value]!)})` : ''}
          </button>
        ))}
      </div>
      {error ? (
        <div className="admin-notice error" role="alert">
          {error === 'denied' ? t('admin-orders:queueDenied') : t('admin-orders:queueFailed')}{' '}
          {error === 'failed' ? (
            <button
              type="button"
              className="admin-secondary-action ops-compact"
              onClick={() => setRevision((value) => value + 1)}
            >
              {t('admin-orders:retry')}
            </button>
          ) : null}
        </div>
      ) : (
        <DataTable<SupportQueueItem>
          caption={t('admin-orders:queueTitle')}
          columns={columns}
          rows={result?.content ?? []}
          rowKey={(item) => item.sourceId}
          getRowHref={(item) => `/admin/orders/${item.orderId}`}
          loading={loading}
          empty={<p>{allClear ? t('admin-orders:queueAllClear') : t('admin-orders:queueEmpty')}</p>}
          pagination={
            result
              ? {
                  page,
                  size: result.size,
                  total: result.totalElements,
                  onPageChange: setPage,
                }
              : undefined
          }
        />
      )}
    </>
  );
}
