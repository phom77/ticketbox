import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Undo2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { ApiClientError, isRequestCanceled } from '../../api/client';
import {
  getRefundRequestState,
  requestRefund,
  withdrawRefundRequest,
  type RefundRequestState,
} from '../../api/refundRequests';
import { Button, Card, Field, TextArea } from '../../components/audience';
import { StatusTag } from './WalletParts';
import { dateFormatter } from '../../data/formatters';
import {
  REASON_MAX_LENGTH,
  blockerNeedsOptionsLink,
  decidedStepKey,
  isOpenRequest,
  refundBlockerKey,
  refundStatusKey,
  refundStatusTones,
  refundSteps,
  validRefundReason,
} from '../../features/refund/refundRequest';
import { Note } from './WalletParts';
import './wallet.css';

const dateTime = dateFormatter({ dateStyle: 'medium', timeStyle: 'short' });

function messageOf(error: unknown, fallback: string) {
  return error instanceof ApiClientError && error.message ? error.message : fallback;
}

/**
 * Refund status and actions for one order: ask for a refund with a reason, follow the request
 * from Requested to Refunded, or withdraw it before the organizer decides.
 */
export function RefundRequestPanel({
  orderId,
  concertId,
  heading = 'h2',
}: {
  orderId: string;
  concertId?: string | null;
  heading?: 'h2' | 'h3';
}) {
  const { t } = useTranslation();
  const [state, setState] = useState<RefundRequestState | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    getRefundRequestState(orderId, controller.signal)
      .then((loaded) => {
        if (controller.signal.aborted) return;
        setState(loaded);
        setFailed(false);
      })
      .catch((error) => {
        if (controller.signal.aborted || isRequestCanceled(error)) return;
        setFailed(true);
      });
    return () => controller.abort();
  }, [orderId, attempt]);

  const reload = useCallback(() => setAttempt((value) => value + 1), []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy || !validRefundReason(reason)) return;
    setBusy(true);
    setNotice(null);
    try {
      await requestRefund(orderId, reason.trim());
      setNotice({ tone: 'success', text: t('customer:refund_sent') });
      setOpen(false);
      setReason('');
      reload();
    } catch (error) {
      setNotice({ tone: 'error', text: messageOf(error, t('customer:refund_sendFailed')) });
    } finally {
      setBusy(false);
    }
  }

  async function withdraw(requestId: string) {
    if (busy) return;
    setBusy(true);
    setNotice(null);
    try {
      await withdrawRefundRequest(orderId, requestId);
      setNotice({ tone: 'success', text: t('customer:refund_withdrawn') });
      reload();
    } catch (error) {
      setNotice({ tone: 'error', text: messageOf(error, t('customer:refund_withdrawFailed')) });
      reload();
    } finally {
      setBusy(false);
    }
  }

  const title = t('customer:refund_title');

  if (failed && !state) {
    return (
      <Card
        className="wl-noprint"
        aria-label={title}
        title={title}
        headingLevel={heading === 'h3' ? 3 : 2}
      >
        <div className="wl-stack">
          <p className="wl-muted">{t('customer:refund_unavailable')}</p>
          <div className="wl-actions">
            <Button onClick={reload}>{t('customer:profilePage_thuLai')}</Button>
          </div>
        </div>
      </Card>
    );
  }
  if (!state) return null;

  const request = state.request ?? null;
  const blockerKey = refundBlockerKey(state.blockedReason);
  const showBlocker = !request || !isOpenRequest(request);
  if (!request && !state.canRequest && !blockerKey && !notice) return null;
  // Orders that were never refundable (not paid, nothing left to refund) stay quiet.
  if (
    !request &&
    !state.canRequest &&
    ['NOT_PAID', 'NO_TICKETS'].includes(state.blockedReason ?? '')
  ) {
    return null;
  }
  const deadline = state.deadline ? dateTime.format(new Date(state.deadline)) : '';
  const postponed = state.origin === 'POSTPONEMENT';

  return (
    <Card
      className="wl-noprint"
      aria-label={title}
      title={title}
      headingLevel={heading === 'h3' ? 3 : 2}
      action={
        request ? (
          <StatusTag tone={refundStatusTones[request.status]}>
            {t(refundStatusKey(request.status, request.origin))}
          </StatusTag>
        ) : null
      }
    >
      <div className="wl-stack">
        {request ? (
          <>
            <ol className="wl-steps" aria-label={t('customer:refund_progress')}>
              {refundSteps(request).map((step) => (
                <li
                  key={step.key}
                  data-state={step.state}
                  data-outcome={step.key === 'decided' ? request.status : undefined}
                >
                  <strong>
                    {step.key === 'decided'
                      ? t(decidedStepKey(request))
                      : t(
                          step.key === 'requested'
                            ? 'customer:refund_step_requested'
                            : 'customer:refund_step_refunded',
                        )}
                  </strong>
                  {step.key === 'requested' ? (
                    <time dateTime={request.createdAt}>
                      {dateTime.format(new Date(request.createdAt))}
                    </time>
                  ) : null}
                  <span className="sr-only">{t(`wallet:step_${step.state}`)}</span>
                </li>
              ))}
            </ol>
            <p className="wl-reason">{request.reason}</p>
            {request.status === 'REJECTED' && request.decisionNote ? (
              <Note tone="danger" title={t('customer:refund_organizerNote')}>
                {request.decisionNote}
              </Note>
            ) : null}
            {request.status === 'REQUESTED' ? (
              <p className="wl-muted">{t('customer:refund_waitingOrganizer')}</p>
            ) : null}
            {request.status === 'APPROVED' ? (
              <p className="wl-muted">
                {t(
                  request.origin === 'POSTPONEMENT'
                    ? 'customer:refund_waitingPlatformPostponed'
                    : 'customer:refund_waitingPlatform',
                )}
              </p>
            ) : null}
            {request.status === 'FAILED' ? (
              <Note tone="danger">{t('customer:refund_failedHelp')}</Note>
            ) : null}
            {request.canWithdraw ? (
              <div className="wl-actions">
                <Button
                  icon={<Undo2 size={18} aria-hidden="true" />}
                  loading={busy}
                  onClick={() => void withdraw(request.id)}
                >
                  {busy ? t('customer:refund_withdrawing') : t('customer:refund_withdraw')}
                </Button>
              </div>
            ) : null}
          </>
        ) : null}

        {showBlocker && !state.canRequest && blockerKey ? (
          <Note tone="neutral">
            {t(blockerKey)}{' '}
            {blockerNeedsOptionsLink(state.blockedReason) && concertId ? (
              <Link to={`/my-tickets/events/${encodeURIComponent(concertId)}/options`}>
                {t('customer:refund_seeOptions')}
              </Link>
            ) : null}
          </Note>
        ) : null}

        {state.canRequest && !open ? (
          <>
            {!request ? (
              <p className="wl-muted">
                {postponed
                  ? t('customer:refund_introPostponed', { date: deadline })
                  : t('customer:refund_intro', { date: deadline })}
              </p>
            ) : null}
            <div className="wl-actions">
              <Button
                variant="primary"
                onClick={() => {
                  setNotice(null);
                  setOpen(true);
                }}
              >
                {t('customer:refund_request')}
              </Button>
            </div>
          </>
        ) : null}

        {state.canRequest && open ? (
          <form className="wl-form" onSubmit={(event) => void submit(event)} noValidate>
            <Field label={t('customer:refund_reasonLabel')} required>
              <TextArea
                value={reason}
                maxLength={REASON_MAX_LENGTH}
                rows={4}
                onChange={(event) => setReason(event.target.value)}
              />
            </Field>
            <ul className="wl-rules">
              <li>{t('customer:refund_ruleFullOrder')}</li>
              <li>
                {postponed
                  ? t('customer:refund_rulePostponed', { date: deadline })
                  : t('customer:refund_ruleWindow', { date: deadline })}
              </li>
              <li>
                {postponed ? t('customer:refund_rulePlatform') : t('customer:refund_ruleOrganizer')}
              </li>
              <li>{t('customer:refund_ruleTickets')}</li>
            </ul>
            <div className="wl-actions">
              <Button
                variant="primary"
                type="submit"
                loading={busy}
                disabled={!validRefundReason(reason)}
              >
                {busy ? t('customer:refund_sending') : t('customer:refund_send')}
              </Button>
              <Button disabled={busy} onClick={() => setOpen(false)}>
                {t('customer:refund_cancelForm')}
              </Button>
            </div>
          </form>
        ) : null}

        {notice ? (
          <Note
            tone={notice.tone === 'error' ? 'danger' : 'success'}
            role={notice.tone === 'error' ? 'alert' : 'status'}
          >
            {notice.text}
          </Note>
        ) : null}
      </div>
    </Card>
  );
}
