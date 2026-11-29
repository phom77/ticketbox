import { useCallback, useEffect, useId, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, Inbox, X } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { WorkspaceSelect } from '../../components/WorkspaceSelect';
import { AdminConfirmDialog } from '../../components/admin/AdminConfirmDialog';
import { useToast } from '../../components/feedback/toast-context';
import { ApiClientError, isRequestCanceled } from '../../api/client';
import {
  approveAdminRefundRequest,
  approveRefundRequest,
  getAdminRefundRequests,
  getOrganizerRefundRequests,
  rejectAdminRefundRequest,
  rejectRefundRequest,
  type ManagedRefundRequest,
  type ManagedRefundRequestPage,
  type RefundRequestStatus,
} from '../../api/refundRequests';
import { currency, dateFormatter } from '../../data/formatters';
import { REASON_MAX_LENGTH } from '../../features/refund/refundRequest';
import './WorkspaceRecords.css';

const dateTime = dateFormatter({ dateStyle: 'medium', timeStyle: 'short' });

type Tab = 'waiting' | 'approved' | 'all';
const tabs: Array<{ id: Tab; statuses: RefundRequestStatus[]; label: string }> = [
  { id: 'waiting', statuses: ['REQUESTED'], label: 'organizer:refundQueue_tabWaiting' },
  { id: 'approved', statuses: ['APPROVED'], label: 'organizer:refundQueue_tabApproved' },
  { id: 'all', statuses: [], label: 'organizer:refundQueue_tabAll' },
];

const statusKeys: Record<RefundRequestStatus, string> = {
  REQUESTED: 'organizer:refundQueue_status_REQUESTED',
  APPROVED: 'organizer:refundQueue_status_APPROVED',
  REJECTED: 'organizer:refundQueue_status_REJECTED',
  WITHDRAWN: 'organizer:refundQueue_status_WITHDRAWN',
  REFUNDED: 'organizer:refundQueue_status_REFUNDED',
  FAILED: 'organizer:refundQueue_status_FAILED',
};

function messageOf(error: unknown, fallback: string) {
  return error instanceof ApiClientError && error.message ? error.message : fallback;
}

const waitingFilters = ['', '1', '3', '7'];

/**
 * Refund requests: approve, or decline with a note. The organizer scope lists the selected
 * organization's events; the admin scope is the platform fallback for requests left waiting.
 */
export function RefundRequestsPage({ scope = 'organizer' }: { scope?: 'organizer' | 'admin' }) {
  const { t } = useTranslation();
  const admin = scope === 'admin';
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const olderParam = params.get('olderThanDays') ?? '';
  const olderThanDays =
    admin && waitingFilters.includes(olderParam) && olderParam ? Number(olderParam) : undefined;
  const [confirming, setConfirming] = useState<ManagedRefundRequest | null>(null);
  const [tab, setTab] = useState<Tab>('waiting');
  const [page, setPage] = useState(0);
  const [result, setResult] = useState<ManagedRefundRequestPage | null>(null);
  const [failed, setFailed] = useState(false);
  const [denied, setDenied] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [rejecting, setRejecting] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const noteId = useId();

  useEffect(() => {
    const controller = new AbortController();
    const statuses = tabs.find((item) => item.id === tab)?.statuses ?? [];
    const request = admin
      ? getAdminRefundRequests(
          {
            statuses,
            olderThanDays: tab === 'waiting' ? olderThanDays : undefined,
            page,
          },
          controller.signal,
        )
      : getOrganizerRefundRequests(statuses, page, controller.signal);
    request
      .then((loaded) => {
        if (controller.signal.aborted) return;
        setResult(loaded);
        setFailed(false);
      })
      .catch((error) => {
        if (controller.signal.aborted || isRequestCanceled(error)) return;
        if (error instanceof ApiClientError && error.status === 403) setDenied(true);
        else setFailed(true);
      });
    return () => controller.abort();
  }, [tab, page, attempt, admin, olderThanDays]);

  const reload = useCallback(() => setAttempt((value) => value + 1), []);

  function choose(next: Tab) {
    setTab(next);
    setPage(0);
    setResult(null);
    setRejecting(null);
  }

  async function approve(item: ManagedRefundRequest) {
    if (busy) return;
    setBusy(item.id);
    try {
      await (admin ? approveAdminRefundRequest : approveRefundRequest)(item.id);
      toast.success(t('organizer:refundQueue_approved'));
    } catch (error) {
      toast.error(messageOf(error, t('organizer:refundQueue_actionFailed')));
    } finally {
      setConfirming(null);
      setBusy(null);
      reload();
    }
  }

  async function reject(event: FormEvent, item: ManagedRefundRequest) {
    event.preventDefault();
    if (busy || !note.trim()) return;
    setBusy(item.id);
    try {
      await (admin ? rejectAdminRefundRequest : rejectRefundRequest)(item.id, note.trim());
      toast.success(t('organizer:refundQueue_rejected'));
      setRejecting(null);
      setNote('');
    } catch (error) {
      toast.error(messageOf(error, t('organizer:refundQueue_actionFailed')));
    } finally {
      setBusy(null);
      reload();
    }
  }

  if (denied) {
    return (
      <div className="workspace-records-panel">
        <p role="alert">{t('organizer:refundQueue_denied')}</p>
      </div>
    );
  }

  return (
    <div className="workspace-records">
      <header className="workspace-records-header">
        <div>
          <h1>{t('organizer:refundQueue_title')}</h1>
          <p className="workspace-records-field-note">
            {t(admin ? 'admin:ops_refundIntro' : 'organizer:refundQueue_intro')}
          </p>
        </div>
      </header>

      <div className="ops-segmented" role="group" aria-label={t('organizer:refundQueue_filter')}>
        {tabs.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={tab === item.id}
            onClick={() => choose(item.id)}
          >
            {t(item.label)}
          </button>
        ))}
      </div>

      {admin && tab === 'waiting' ? (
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
                setResult(null);
              }}
            />
          </div>
        </div>
      ) : null}

      {failed ? (
        <div className="workspace-records-panel">
          <p role="alert">{t('organizer:refundQueue_loadFailed')}</p>
          <button className="admin-secondary-action" type="button" onClick={reload}>
            {t('organizer:refundQueue_retry')}
          </button>
        </div>
      ) : !result ? (
        <p role="status">{t('organizer:refundQueue_loading')}</p>
      ) : result.content.length === 0 ? (
        <section className="ops-empty">
          <Inbox size={28} aria-hidden="true" />
          <p>
            {t(
              tab === 'waiting'
                ? 'organizer:refundQueue_emptyWaiting'
                : 'organizer:refundQueue_empty',
            )}
          </p>
        </section>
      ) : (
        <section className="workspace-records-panel" aria-label={t('organizer:refundQueue_title')}>
          <div
            className="admin-table-wrap"
            tabIndex={0}
            role="region"
            aria-label={t('organizer:refundQueue_title')}
          >
            <table className="admin-table">
              <thead>
                <tr>
                  <th>{t('organizer:refundQueue_colOrder')}</th>
                  <th>{t('organizer:refundQueue_colReason')}</th>
                  <th>{t('organizer:refundQueue_colRequested')}</th>
                  <th>{t('organizer:refundQueue_colStatus')}</th>
                  <th>{t('organizer:refundQueue_colActions')}</th>
                </tr>
              </thead>
              <tbody>
                {result.content.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <strong>{item.concertTitle}</strong>
                      <br />
                      {admin ? (
                        <Link
                          to={'/admin/orders?' + new URLSearchParams({ orderId: item.orderId })}
                        >
                          {item.orderReference ?? item.orderId}
                        </Link>
                      ) : (
                        (item.orderReference ?? item.orderId)
                      )}
                      <br />
                      {currency.format(item.amount)}
                    </td>
                    <td>
                      {item.reason}
                      {item.decisionNote ? (
                        <>
                          <br />
                          <small>
                            {t('organizer:refundQueue_note')}: {item.decisionNote}
                          </small>
                        </>
                      ) : null}
                    </td>
                    <td>
                      <time dateTime={item.createdAt}>
                        {dateTime.format(new Date(item.createdAt))}
                      </time>
                    </td>
                    <td>
                      {t(statusKeys[item.status])}
                      {item.awaitingCase ? (
                        <>
                          <br />
                          <small>{t('organizer:refundQueue_awaitingCase')}</small>
                        </>
                      ) : null}
                    </td>
                    <td>
                      {item.status === 'REQUESTED' || item.awaitingCase ? (
                        rejecting === item.id ? (
                          <form
                            onSubmit={(event) => void reject(event, item)}
                            className="workspace-records-form"
                          >
                            <label className="workspace-records-field" htmlFor={noteId}>
                              {t('organizer:refundQueue_noteLabel')}
                              <textarea
                                id={noteId}
                                value={note}
                                maxLength={REASON_MAX_LENGTH}
                                required
                                onChange={(event) => setNote(event.target.value)}
                              />
                            </label>
                            <button
                              className="admin-primary-action"
                              type="submit"
                              disabled={busy !== null || !note.trim()}
                            >
                              {t('organizer:refundQueue_sendDecline')}
                            </button>
                            <button
                              className="admin-secondary-action"
                              type="button"
                              disabled={busy !== null}
                              onClick={() => setRejecting(null)}
                            >
                              {t('organizer:refundQueue_cancel')}
                            </button>
                          </form>
                        ) : (
                          <div className="workspace-records-actions">
                            <button
                              className="admin-primary-action ops-compact"
                              type="button"
                              disabled={busy !== null}
                              onClick={() => (admin ? setConfirming(item) : void approve(item))}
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
                                disabled={busy !== null}
                                onClick={() => {
                                  setRejecting(item.id);
                                  setNote('');
                                }}
                              >
                                <X size={16} aria-hidden="true" />
                                {t('organizer:refundQueue_decline')}
                              </button>
                            ) : null}
                          </div>
                        )
                      ) : (
                        '—'
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {result.totalPages > 1 ? (
            <nav
              className="workspace-records-toolbar"
              aria-label={t('organizer:refundQueue_pages')}
            >
              <button
                className="admin-secondary-action"
                type="button"
                disabled={page === 0}
                onClick={() => setPage(page - 1)}
              >
                {t('organizer:refundQueue_previous')}
              </button>
              <span>
                {t('organizer:refundQueue_page', { page: page + 1, total: result.totalPages })}
              </span>
              <button
                className="admin-secondary-action"
                type="button"
                disabled={page + 1 >= result.totalPages}
                onClick={() => setPage(page + 1)}
              >
                {t('organizer:refundQueue_next')}
              </button>
            </nav>
          ) : null}
        </section>
      )}
      {confirming ? (
        <AdminConfirmDialog
          title={t('admin:ops_refundApproveTitle')}
          description={t('admin:ops_refundApproveBody', {
            amount: currency.format(confirming.amount),
            order: confirming.orderReference ?? confirming.orderId,
          })}
          confirmLabel={t('organizer:refundQueue_approve')}
          destructive={false}
          loading={busy !== null}
          onConfirm={() => void approve(confirming)}
          onClose={() => setConfirming(null)}
        />
      ) : null}
    </div>
  );
}
