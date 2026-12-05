import { Check, X } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { ApiClientError, isRequestCanceled } from '../../api/client';
import {
  approveRefundRequest,
  getOrganizerRefundRequests,
  rejectRefundRequest,
  type ManagedRefundRequest,
  type ManagedRefundRequestPage,
  type RefundRequestStatus,
} from '../../api/refundRequests';
import { getSalesSummary, type SalesSummary } from '../../api/sales';
import { useToast } from '../../components/feedback/toast-context';
import {
  Badge,
  Button,
  Callout,
  Card,
  ConfirmDialog,
  DataTable,
  EmptyState,
  Field,
  formatDateRange,
  Page,
  PageHeader,
  SegmentedControl,
  StatTile,
  TextArea,
  type BadgeTone,
  type DataTableColumn,
  type SegmentOption,
} from '../../components/ui';
import { formatMoney } from '../../data/formatters';
import { CurrencyNote } from '../../features/reporting/CurrencyNote';
import { useDisplayMoney } from '../../features/reporting/useDisplayMoney';
import { formatAdminDateTime } from '../../features/format/adminDateTime';
import { REASON_MAX_LENGTH } from '../../features/refund/refundRequest';
import { presetRange } from '../../features/reporting/salesPeriod';
import '../../features/workspace/adminDashboardEvents.css';
import '../../features/workspace/adminDirectory.css';
import '../../features/orders/adminOrdersLayout.css';

type Tab = 'waiting' | 'approved' | 'rejected' | 'withdrawn' | 'refunded' | 'failed' | 'all';
const tabs: Array<{ id: Tab; statuses: RefundRequestStatus[]; label: string }> = [
  { id: 'waiting', statuses: ['REQUESTED'], label: 'organizer:refundQueue_tabWaiting' },
  { id: 'approved', statuses: ['APPROVED'], label: 'organizer:refundQueue_tabApproved' },
  { id: 'rejected', statuses: ['REJECTED'], label: 'organizer:refundQueue_tabRejected' },
  { id: 'withdrawn', statuses: ['WITHDRAWN'], label: 'organizer:refundQueue_tabWithdrawn' },
  { id: 'refunded', statuses: ['REFUNDED'], label: 'organizer:refundQueue_tabRefunded' },
  { id: 'failed', statuses: ['FAILED'], label: 'organizer:refundQueue_tabFailed' },
  { id: 'all', statuses: [], label: 'organizer:refundQueue_tabAll' },
];

const statusTones: Record<RefundRequestStatus, BadgeTone> = {
  REQUESTED: 'warning',
  APPROVED: 'info',
  REFUNDED: 'success',
  REJECTED: 'danger',
  FAILED: 'danger',
  WITHDRAWN: 'neutral',
};

function messageOf(error: unknown, fallback: string) {
  return error instanceof ApiClientError && error.message ? error.message : fallback;
}

const money = (item: ManagedRefundRequest) => formatMoney(item.amount, item.currency ?? 'VND');

/** Refund requests of the selected organization's events: approve, or decline with a note. */
export function RefundRequestsPage() {
  const display = useDisplayMoney();
  const { t } = useTranslation();
  const toast = useToast();
  const [tab, setTab] = useState<Tab>('waiting');
  const [page, setPage] = useState(0);
  const [result, setResult] = useState<ManagedRefundRequestPage | null>(null);
  const [failed, setFailed] = useState(false);
  const [denied, setDenied] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [approving, setApproving] = useState<ManagedRefundRequest | null>(null);
  const [declining, setDeclining] = useState<ManagedRefundRequest | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [counts, setCounts] = useState<Partial<Record<Tab, number>>>({});
  const [summary, setSummary] = useState<SalesSummary | null>(null);
  const period = presetRange('last30');

  useEffect(() => {
    const controller = new AbortController();
    setResult(null);
    setFailed(false);
    const statuses = tabs.find((item) => item.id === tab)?.statuses ?? [];
    getOrganizerRefundRequests(statuses, page, controller.signal)
      .then((loaded) => {
        if (!controller.signal.aborted) setResult(loaded);
      })
      .catch((error) => {
        if (controller.signal.aborted || isRequestCanceled(error)) return;
        if (error instanceof ApiClientError && error.status === 403) setDenied(true);
        else setFailed(true);
      });
    return () => controller.abort();
  }, [tab, page, attempt]);

  // Counts per status come from one-row pages; a failed count is simply left out.
  useEffect(() => {
    const controller = new AbortController();
    for (const item of tabs) {
      getOrganizerRefundRequests(item.statuses, 0, controller.signal, 1)
        .then((loaded) => {
          if (!controller.signal.aborted)
            setCounts((current) => ({ ...current, [item.id]: loaded.totalElements }));
        })
        .catch(() => undefined);
    }
    return () => controller.abort();
  }, [attempt]);

  // What refunds did to sales over the last 30 days; money is omitted without FINANCE.
  useEffect(() => {
    const controller = new AbortController();
    getSalesSummary(period, controller.signal)
      .then((loaded) => {
        if (!controller.signal.aborted) setSummary(loaded);
      })
      .catch(() => undefined);
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt, period.from, period.to]);

  const reload = useCallback(() => setAttempt((value) => value + 1), []);

  async function approve(item: ManagedRefundRequest) {
    if (busy) return;
    setBusy(true);
    try {
      await approveRefundRequest(item.id);
      toast.success(t('organizer:refundQueue_approved'));
    } catch (error) {
      toast.error(messageOf(error, t('organizer:refundQueue_actionFailed')));
    } finally {
      setApproving(null);
      setBusy(false);
      reload();
    }
  }

  async function decline(item: ManagedRefundRequest) {
    if (busy || !note.trim()) return;
    setBusy(true);
    try {
      await rejectRefundRequest(item.id, note.trim());
      toast.success(t('organizer:refundQueue_rejected'));
      setDeclining(null);
      setNote('');
    } catch (error) {
      // The dialog stays open with the typed note so the organizer can retry.
      toast.error(messageOf(error, t('organizer:refundQueue_actionFailed')));
    } finally {
      setBusy(false);
      reload();
    }
  }

  if (denied) {
    return (
      <Page>
        <PageHeader title={t('organizer:refundQueue_title')} />
        <Callout tone="danger" role="alert" title={t('organizer:refundQueue_denied')} />
      </Page>
    );
  }

  const columns: DataTableColumn<ManagedRefundRequest>[] = [
    {
      key: 'order',
      header: t('organizer:refundQueue_colOrder'),
      cell: (item) => (
        <span className="adm-cell-stack">
          <strong>{item.concertTitle}</strong>
          <Link to={`/organizer/orders/${item.orderId}`}>
            {item.orderReference ?? item.orderId}
          </Link>
        </span>
      ),
    },
    {
      key: 'amount',
      header: t('admin-orders:colAmount'),
      numeric: true,
      cell: money,
    },
    {
      key: 'reason',
      header: t('organizer:refundQueue_colReason'),
      cell: (item) => (
        <>
          {item.reason}
          {item.decisionNote ? (
            <span className="adm-muted adm-block">
              {t('organizer:refundQueue_note')}: {item.decisionNote}
            </span>
          ) : null}
        </>
      ),
    },
    {
      key: 'requested',
      header: t('organizer:refundQueue_colRequested'),
      mono: true,
      cell: (item) => <time dateTime={item.createdAt}>{formatAdminDateTime(item.createdAt)}</time>,
    },
    {
      key: 'status',
      header: t('organizer:refundQueue_colStatus'),
      cell: (item) => (
        <span className="adm-cell-stack">
          <Badge tone={statusTones[item.status] ?? 'neutral'}>
            {t(`organizer:refundQueue_status_${item.status}`)}
          </Badge>
          <span className="adm-muted">{t(`organizer:refundQueue_origin_${item.origin}`)}</span>
          {item.awaitingCase ? (
            <span className="adm-muted">{t('organizer:refundQueue_awaitingCase')}</span>
          ) : null}
        </span>
      ),
    },
    {
      key: 'actions',
      header: t('organizer:refundQueue_colActions'),
      hideHeader: true,
      interactive: true,
      align: 'end',
      cell: (item) =>
        item.status === 'REQUESTED' || item.awaitingCase ? (
          <span className="adm-badges">
            <Button
              variant="primary"
              size="sm"
              disabled={busy}
              icon={<Check size={16} aria-hidden="true" />}
              onClick={() => setApproving(item)}
            >
              {item.awaitingCase
                ? t('organizer:refundQueue_retryHandoff')
                : t('organizer:refundQueue_approve')}
            </Button>
            {item.status === 'REQUESTED' ? (
              <Button
                size="sm"
                disabled={busy}
                icon={<X size={16} aria-hidden="true" />}
                onClick={() => {
                  setDeclining(item);
                  setNote('');
                }}
              >
                {t('organizer:refundQueue_decline')}
              </Button>
            ) : null}
          </span>
        ) : (
          '—'
        ),
    },
  ];
  const options: SegmentOption<Tab>[] = tabs.map((item) => ({
    value: item.id,
    label: t(item.label),
    count: counts[item.id],
    countTone: item.id === 'waiting' ? 'warning' : undefined,
  }));
  const vnd = (amount?: number) => (amount === undefined ? null : display.format(amount));

  return (
    <Page>
      <PageHeader
        title={t('organizer:refundQueue_title')}
        description={t('organizer:refundQueue_intro')}
      />
      {summary && summary.netSales !== undefined ? (
        <Card
          title={t('organizer:refundQueue_effectTitle')}
          description={t('organizer:refundQueue_effectNote', {
            period: formatDateRange(period),
          })}
        >
          <div className="admin-orders-stats">
            <StatTile label={t('organizer:orders_statGross')} value={vnd(summary.grossSales)} />
            <StatTile label={t('organizer:orders_statRefunds')} value={vnd(summary.refunds)} />
            <StatTile label={t('organizer:orders_statNet')} value={vnd(summary.netSales)} />
          </div>
          <CurrencyNote display={display} />
        </Card>
      ) : null}
      <SegmentedControl
        appearance="chips"
        label={t('organizer:refundQueue_filter')}
        value={tab}
        onChange={(next) => {
          setTab(next);
          setPage(0);
        }}
        options={options}
      />
      {failed ? (
        <div role="alert">
          <EmptyState
            title={t('organizer:refundQueue_loadFailed')}
            action={
              <Button size="sm" onClick={reload}>
                {t('organizer:refundQueue_retry')}
              </Button>
            }
          />
        </div>
      ) : (
        <DataTable<ManagedRefundRequest>
          caption={t('organizer:refundQueue_title')}
          columns={columns}
          rows={result?.content ?? []}
          rowKey={(item) => item.id}
          loading={!result}
          empty={
            <p>
              {t(
                tab === 'waiting'
                  ? 'organizer:refundQueue_emptyWaiting'
                  : 'organizer:refundQueue_empty',
              )}
            </p>
          }
          pagination={
            result
              ? { page, size: result.size, total: result.totalElements, onPageChange: setPage }
              : undefined
          }
        />
      )}
      {approving ? (
        <ConfirmDialog
          title={t('organizer:refundQueue_approveTitle')}
          description={t('organizer:refundQueue_approveBody', {
            amount: money(approving),
            order: approving.orderReference ?? approving.orderId,
          })}
          confirmLabel={t('organizer:refundQueue_approve')}
          destructive={false}
          loading={busy}
          onConfirm={() => void approve(approving)}
          onClose={() => setApproving(null)}
        >
          <p>{t('organizer:refundQueue_approveEffect', { amount: money(approving) })}</p>
        </ConfirmDialog>
      ) : null}
      {declining ? (
        <ConfirmDialog
          title={t('admin-orders:declineTitle')}
          description={t('admin-orders:declineBody', {
            amount: money(declining),
            order: declining.orderReference ?? declining.orderId,
          })}
          confirmLabel={t('organizer:refundQueue_sendDecline')}
          loading={busy}
          confirmDisabled={!note.trim()}
          onConfirm={() => void decline(declining)}
          onClose={() => setDeclining(null)}
        >
          <Field label={t('organizer:refundQueue_noteLabel')} required>
            <TextArea
              value={note}
              maxLength={REASON_MAX_LENGTH}
              rows={3}
              onChange={(event) => setNote(event.target.value)}
            />
          </Field>
        </ConfirmDialog>
      ) : null}
    </Page>
  );
}
