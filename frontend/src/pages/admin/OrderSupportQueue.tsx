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
import { useToast } from '../../components/feedback/toast-context';
import {
  Badge,
  Button,
  ButtonLink,
  Callout,
  DataTable,
  Mono,
  Page,
  PageHeader,
  SegmentedControl,
  type BadgeTone,
  type DataTableColumn,
} from '../../components/ui';
import { formatAdminDateTime } from '../../features/format/adminDateTime';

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
      cell: (item) => <Mono>{item.referenceCode ?? t('admin-orders:openOrder')}</Mono>,
    },
    {
      key: 'state',
      header: t('admin-orders:colProblem'),
      cell: (item) => (
        <Badge tone={stateTones[item.state] ?? 'neutral'}>
          {t(`admin-orders:queueState_${item.state}`, { defaultValue: item.state })}
        </Badge>
      ),
    },
    {
      key: 'updated',
      header: t('admin-orders:colUpdated'),
      mono: true,
      cell: (item) => <time dateTime={item.updatedAt}>{formatAdminDateTime(item.updatedAt)}</time>,
    },
    {
      key: 'actions',
      header: t('admin-orders:colActions'),
      hideHeader: true,
      interactive: true,
      align: 'end',
      cell: (item) => (
        <span className="admin-orders-row-actions">
          {retryLabel && item.retryable ? (
            <Button
              size="sm"
              disabled={pending !== null && pending !== `${kind}:${item.sourceId}`}
              loading={pending === `${kind}:${item.sourceId}`}
              onClick={() => void retry(item)}
            >
              {pending === `${kind}:${item.sourceId}` ? t('admin-orders:queueSending') : retryLabel}
            </Button>
          ) : null}
          <ButtonLink size="sm" to={`/admin/orders/${item.orderId}`}>
            {t('admin-orders:inspectOrder')}
          </ButtonLink>
        </span>
      ),
    },
  ];

  const allClear = kinds.every((value) => counts[value] === 0);

  return (
    <Page>
      <PageHeader
        title={t('admin-orders:queueTitle')}
        description={t('admin-orders:queueDescription')}
        actions={<ButtonLink to="/admin/orders">{t('admin-orders:backToOrders')}</ButtonLink>}
      />
      <SegmentedControl<SupportQueueKind>
        appearance="chips"
        label={t('admin-orders:queueKind')}
        value={kind}
        onChange={choose}
        options={kinds.map((value) => ({
          value,
          label: t(`admin-orders:queueKind_${value}`),
          count: counts[value],
          countTone: value === 'PENDING_REFUND' ? 'warning' : 'danger',
        }))}
      />
      {error ? (
        <Callout
          tone="danger"
          role="alert"
          title={error === 'denied' ? t('admin-orders:queueDenied') : t('admin-orders:queueFailed')}
          actions={
            error === 'failed' ? (
              <Button size="sm" onClick={() => setRevision((value) => value + 1)}>
                {t('admin-orders:retry')}
              </Button>
            ) : undefined
          }
        />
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
    </Page>
  );
}
