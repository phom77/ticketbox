import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, X } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { WorkspaceSelect } from '../../components/WorkspaceSelect';
import {
  Badge,
  Button,
  Callout,
  ConfirmDialog,
  DataTable,
  EmptyState,
  Field,
  FilterBar,
  Page,
  PageHeader,
  SegmentedControl,
  TextArea,
  type BadgeTone,
  type DataTableColumn,
} from '../../components/ui';
import { useToast } from '../../components/feedback/toast-context';
import { ApiClientError, isRequestCanceled } from '../../api/client';
import {
  approveAdminRefundRequest,
  getAdminRefundRequests,
  rejectAdminRefundRequest,
  type ManagedRefundRequest,
  type ManagedRefundRequestPage,
  type RefundRequestStatus,
} from '../../api/refundRequests';
import { formatMoney } from '../../data/formatters';
import { formatAdminDateTime } from '../../features/format/adminDateTime';
import { REASON_MAX_LENGTH } from '../../features/refund/refundRequest';
import { formatAge } from './queueAge';
import { ESCALATION_DAYS } from './queueSummaries';
import './adminDashboardEvents.css';
import './adminDirectory.css';

type Tab = 'waiting' | 'approved' | 'all';
const tabs: Array<{ id: Tab; statuses: RefundRequestStatus[]; label: string }> = [
  { id: 'waiting', statuses: ['REQUESTED'], label: 'organizer:refundQueue_tabWaiting' },
  { id: 'approved', statuses: ['APPROVED'], label: 'organizer:refundQueue_tabApproved' },
  { id: 'all', statuses: [], label: 'organizer:refundQueue_tabAll' },
];
const waitingFilters = ['', '1', '3', '7'];
const DAY = 86_400_000;

const statusTones: Record<RefundRequestStatus, BadgeTone> = {
  REQUESTED: 'warning',
  APPROVED: 'info',
  REFUNDED: 'success',
  REJECTED: 'danger',
  FAILED: 'danger',
  WITHDRAWN: 'neutral',
};

function ageTone(createdAt: string): BadgeTone {
  const days = (Date.now() - Date.parse(createdAt)) / DAY;
  return days >= ESCALATION_DAYS ? 'danger' : days >= 1 ? 'warning' : 'neutral';
}

function messageOf(error: unknown, fallback: string) {
  return error instanceof ApiClientError && error.message ? error.message : fallback;
}

const money = (item: ManagedRefundRequest) => formatMoney(item.amount, item.currency ?? 'VND');

/** Platform fallback for refund requests left waiting; approving or declining always names the amount. */
export function AdminRefundRequestsPage() {
  const { t } = useTranslation();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const olderParam = params.get('olderThanDays') ?? '';
  const olderThanDays =
    waitingFilters.includes(olderParam) && olderParam ? Number(olderParam) : undefined;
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

  useEffect(() => {
    const controller = new AbortController();
    setResult(null);
    setFailed(false);
    const statuses = tabs.find((item) => item.id === tab)?.statuses ?? [];
    getAdminRefundRequests(
      { statuses, olderThanDays: tab === 'waiting' ? olderThanDays : undefined, page },
      controller.signal,
    )
      .then((loaded) => {
        if (!controller.signal.aborted) setResult(loaded);
      })
      .catch((error) => {
        if (controller.signal.aborted || isRequestCanceled(error)) return;
        if (error instanceof ApiClientError && error.status === 403) setDenied(true);
        else setFailed(true);
      });
    return () => controller.abort();
  }, [tab, page, attempt, olderThanDays]);

  const reload = useCallback(() => setAttempt((value) => value + 1), []);

  async function approve(item: ManagedRefundRequest) {
    if (busy) return;
    setBusy(true);
    try {
      await approveAdminRefundRequest(item.id);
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
      await rejectAdminRefundRequest(item.id, note.trim());
      toast.success(t('organizer:refundQueue_rejected'));
    } catch (error) {
      toast.error(messageOf(error, t('organizer:refundQueue_actionFailed')));
    } finally {
      setDeclining(null);
      setNote('');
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

  const rows = result?.content ?? [];
  const showBuyer = rows.some((item) => item.buyerEmail);
  const showProvider = rows.some((item) => item.provider);
  const clearFilters = () => {
    const next = new URLSearchParams(params);
    next.delete('olderThanDays');
    setParams(next, { replace: true });
  };

  const allColumns: Array<DataTableColumn<ManagedRefundRequest> | false> = [
    {
      key: 'order',
      header: t('organizer:refundQueue_colOrder'),
      cell: (item) => (
        <>
          <strong>{item.orderReference ?? item.orderId}</strong>
          <span className="adm-muted adm-block">{item.concertTitle}</span>
        </>
      ),
    },
    showBuyer && {
      key: 'buyer',
      header: t('admin:refunds_colBuyer'),
      cell: (item) => item.buyerEmail || '—',
    },
    showProvider && {
      key: 'provider',
      header: t('admin:refunds_colProvider'),
      cell: (item) =>
        item.provider ? (
          <Badge>{t(`admin:provider_${item.provider}`, { defaultValue: item.provider })}</Badge>
        ) : (
          '—'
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
      cell: (item) => (
        <span className="adm-cell-stack">
          <time dateTime={item.createdAt}>{formatAdminDateTime(item.createdAt)}</time>
          {item.status === 'REQUESTED' ? (
            <Badge tone={ageTone(item.createdAt)}>
              {t('admin-orders:refundWaiting', { age: formatAge(item.createdAt) })}
            </Badge>
          ) : null}
        </span>
      ),
    },
    // Everything on the "Waiting for you" tab is waiting, so a Status column would repeat itself.
    tab !== 'waiting' && {
      key: 'status',
      header: t('organizer:refundQueue_colStatus'),
      cell: (item) => (
        <span className="adm-cell-stack">
          <Badge tone={statusTones[item.status] ?? 'neutral'}>
            {t(`organizer:refundQueue_status_${item.status}`)}
          </Badge>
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
  const columns = allColumns.filter(
    (column): column is DataTableColumn<ManagedRefundRequest> => !!column,
  );
  const filtered = tab === 'waiting' && olderThanDays !== undefined;

  return (
    <Page>
      <PageHeader
        title={t('organizer:refundQueue_title')}
        description={t('admin:ops_refundIntro')}
        actions={
          <SegmentedControl
            label={t('organizer:refundQueue_filter')}
            value={tab}
            onChange={(next) => {
              setTab(next);
              setPage(0);
            }}
            options={tabs.map((item) => ({ value: item.id, label: t(item.label) }))}
          />
        }
      />
      {tab === 'waiting' ? (
        <FilterBar
          chips={
            olderThanDays !== undefined
              ? [
                  {
                    key: 'older',
                    label: t('admin:ops_refundOlderThan', { count: olderThanDays }),
                    onRemove: clearFilters,
                  },
                ]
              : []
          }
          onClearAll={clearFilters}
        >
          <WorkspaceSelect
            label={t('admin:ops_refundWaitingLonger')}
            value={waitingFilters.includes(olderParam) ? olderParam : ''}
            options={waitingFilters.map((value) => ({
              value,
              label: value
                ? t('admin:ops_refundOlderThan', { count: Number(value) })
                : t('admin:ops_refundAnyAge'),
            }))}
            onChange={(value) => {
              const next = new URLSearchParams(params);
              if (value) next.set('olderThanDays', value);
              else next.delete('olderThanDays');
              setParams(next, { replace: true });
              setPage(0);
            }}
          />
        </FilterBar>
      ) : null}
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
          rows={rows}
          rowKey={(item) => item.id}
          getRowHref={(item) => `/admin/orders/${item.orderId}`}
          loading={!result}
          filtered={filtered}
          empty={
            <p>
              {t(
                tab === 'waiting'
                  ? 'organizer:refundQueue_emptyWaiting'
                  : 'organizer:refundQueue_empty',
              )}
            </p>
          }
          filteredEmpty={<p>{t('admin:refunds_emptyFiltered')}</p>}
          onClearFilters={clearFilters}
          pagination={
            result
              ? { page, size: result.size, total: result.totalElements, onPageChange: setPage }
              : undefined
          }
        />
      )}
      {approving ? (
        <ConfirmDialog
          title={t('admin:ops_refundApproveTitle')}
          description={t('admin:ops_refundApproveBody', {
            amount: money(approving),
            order: approving.orderReference ?? approving.orderId,
          })}
          confirmLabel={t('organizer:refundQueue_approve')}
          destructive={false}
          loading={busy}
          onConfirm={() => void approve(approving)}
          onClose={() => setApproving(null)}
        />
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
