import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, X } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { WorkspaceSelect } from '../../components/WorkspaceSelect';
import { AdminConfirmDialog } from '../../components/admin/AdminConfirmDialog';
import { AdminPageHeader } from '../../components/admin/AdminPageHeader';
import { DataTable, type DataTableColumn } from '../../components/admin/DataTable';
import { StatusBadge } from '../../components/admin/StatusBadge';
import type { BadgeTone } from '../../components/admin/statusTones';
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
import { currency } from '../../data/formatters';
import { formatAdminDateTime } from '../../features/format/adminDateTime';
import { REASON_MAX_LENGTH } from '../../features/refund/refundRequest';
import { formatAge } from './queueAge';
import { ESCALATION_DAYS } from './queueSummaries';

type Tab = 'waiting' | 'approved' | 'all';
const tabs: Array<{ id: Tab; statuses: RefundRequestStatus[]; label: string }> = [
  { id: 'waiting', statuses: ['REQUESTED'], label: 'organizer:refundQueue_tabWaiting' },
  { id: 'approved', statuses: ['APPROVED'], label: 'organizer:refundQueue_tabApproved' },
  { id: 'all', statuses: [], label: 'organizer:refundQueue_tabAll' },
];
const waitingFilters = ['', '1', '3', '7'];
const DAY = 86_400_000;

function ageTone(createdAt: string): BadgeTone {
  const days = (Date.now() - Date.parse(createdAt)) / DAY;
  return days >= ESCALATION_DAYS ? 'danger' : days >= 1 ? 'warning' : 'neutral';
}

function messageOf(error: unknown, fallback: string) {
  return error instanceof ApiClientError && error.message ? error.message : fallback;
}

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
      <>
        <AdminPageHeader title={t('organizer:refundQueue_title')} />
        <p className="admin-notice error" role="alert">
          {t('organizer:refundQueue_denied')}
        </p>
      </>
    );
  }

  const allColumns: DataTableColumn<ManagedRefundRequest>[] = [
    {
      key: 'order',
      header: t('organizer:refundQueue_colOrder'),
      cell: (item) => (
        <>
          <strong>{item.orderReference ?? item.orderId}</strong>
          <span className="admin-table-secondary">{item.concertTitle}</span>
        </>
      ),
    },
    {
      key: 'amount',
      header: t('admin-orders:colAmount'),
      align: 'end',
      cell: (item) => currency.format(item.amount),
    },
    {
      key: 'reason',
      header: t('organizer:refundQueue_colReason'),
      cell: (item) => (
        <>
          {item.reason}
          {item.decisionNote ? (
            <span className="admin-table-secondary">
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
        <>
          <time dateTime={item.createdAt}>{formatAdminDateTime(item.createdAt)}</time>
          {item.status === 'REQUESTED' ? (
            <StatusBadge tone={ageTone(item.createdAt)}>
              {t('admin-orders:refundWaiting', { age: formatAge(item.createdAt) })}
            </StatusBadge>
          ) : null}
        </>
      ),
    },
    {
      key: 'status',
      header: t('organizer:refundQueue_colStatus'),
      cell: (item) => (
        <>
          {t(`organizer:refundQueue_status_${item.status}`)}
          {item.awaitingCase ? (
            <span className="admin-table-secondary">{t('organizer:refundQueue_awaitingCase')}</span>
          ) : null}
        </>
      ),
    },
    {
      key: 'actions',
      header: t('organizer:refundQueue_colActions'),
      interactive: true,
      cell: (item) =>
        item.status === 'REQUESTED' || item.awaitingCase ? (
          <div className="adm-row-actions">
            <button
              className="admin-primary-action ops-compact"
              type="button"
              disabled={busy}
              onClick={() => setApproving(item)}
            >
              <Check size={16} aria-hidden="true" />
              {item.awaitingCase
                ? t('organizer:refundQueue_retryHandoff')
                : t('organizer:refundQueue_approve')}
            </button>
            {item.status === 'REQUESTED' ? (
              <button
                className="admin-secondary-action ops-compact"
                type="button"
                disabled={busy}
                onClick={() => {
                  setDeclining(item);
                  setNote('');
                }}
              >
                <X size={16} aria-hidden="true" />
                {t('organizer:refundQueue_decline')}
              </button>
            ) : null}
          </div>
        ) : (
          '—'
        ),
    },
  ];

  // Everything on the "Waiting for you" tab is waiting, so a Status column would repeat itself.
  const columns = allColumns.filter((column) => !(tab === 'waiting' && column.key === 'status'));

  return (
    <>
      <AdminPageHeader
        title={t('organizer:refundQueue_title')}
        description={t('admin:ops_refundIntro')}
      />
      <div className="ops-segmented" role="group" aria-label={t('organizer:refundQueue_filter')}>
        {tabs.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={tab === item.id}
            onClick={() => {
              setTab(item.id);
              setPage(0);
            }}
          >
            {t(item.label)}
          </button>
        ))}
      </div>
      {tab === 'waiting' ? (
        <div className="ops-toolbar">
          <div className="ops-field ops-field-select">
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
          </div>
        </div>
      ) : null}
      {failed ? (
        <div className="admin-notice error" role="alert">
          {t('organizer:refundQueue_loadFailed')}{' '}
          <button className="admin-secondary-action ops-compact" type="button" onClick={reload}>
            {t('organizer:refundQueue_retry')}
          </button>
        </div>
      ) : (
        <DataTable<ManagedRefundRequest>
          caption={t('organizer:refundQueue_title')}
          columns={columns}
          rows={result?.content ?? []}
          rowKey={(item) => item.id}
          getRowHref={(item) => `/admin/orders/${item.orderId}`}
          loading={!result}
          filtered={tab === 'waiting' && olderThanDays !== undefined}
          empty={
            <p>
              {t(
                tab === 'waiting'
                  ? 'organizer:refundQueue_emptyWaiting'
                  : 'organizer:refundQueue_empty',
              )}
            </p>
          }
          onClearFilters={() => {
            const next = new URLSearchParams(params);
            next.delete('olderThanDays');
            setParams(next, { replace: true });
          }}
          pagination={
            result
              ? { page, size: result.size, total: result.totalElements, onPageChange: setPage }
              : undefined
          }
        />
      )}
      {approving ? (
        <AdminConfirmDialog
          title={t('admin:ops_refundApproveTitle')}
          description={t('admin:ops_refundApproveBody', {
            amount: currency.format(approving.amount),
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
        <AdminConfirmDialog
          title={t('admin-orders:declineTitle')}
          description={t('admin-orders:declineBody', {
            amount: currency.format(declining.amount),
            order: declining.orderReference ?? declining.orderId,
          })}
          confirmLabel={t('organizer:refundQueue_sendDecline')}
          loading={busy}
          confirmDisabled={!note.trim()}
          onConfirm={() => void decline(declining)}
          onClose={() => setDeclining(null)}
        >
          <label className="admin-field">
            <span>{t('organizer:refundQueue_noteLabel')}</span>
            <textarea
              value={note}
              maxLength={REASON_MAX_LENGTH}
              rows={3}
              required
              onChange={(event) => setNote(event.target.value)}
            />
          </label>
        </AdminConfirmDialog>
      ) : null}
    </>
  );
}
