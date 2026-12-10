import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import { Check, RefreshCw, X } from 'lucide-react';
import { ApiClientError, isRequestCanceled } from '../../api/client';
import {
  decideTransfer,
  getTransfer,
  type TicketTransfer,
  type TransferAction,
} from '../../api/tickets';
import { BuyerState } from '../../components/audience';
import { DetailSkeleton } from '../../components/audience';
import { Button, ButtonLink, type BadgeTone } from '../../components/audience';
import { dateFormatter } from '../../data/formatters';
import { useAuth } from '../../features/auth/AuthContext';
import { useEventPosters } from '../../features/event/useEventPosters';
import { seatDescription } from '../../features/performance/checkoutPresentation';
import { Note, Poster, StatusTag, WalletHeader } from './WalletParts';
import './wallet.css';

const eventDateTime = dateFormatter({
  weekday: 'short',
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});
const dateTime = dateFormatter({ dateStyle: 'medium', timeStyle: 'short' });

const finalTones: Record<string, BadgeTone> = {
  ACCEPTED: 'success',
  DECLINED: 'neutral',
  CANCELLED: 'neutral',
  EXPIRED: 'warning',
};

export function TransferOfferPage() {
  const { user } = useAuth();
  const { transferId = '' } = useParams();
  return user ? <TransferOffer key={user.id + ':' + transferId} transferId={transferId} /> : null;
}

function TransferOffer({ transferId }: { transferId: string }) {
  const { t } = useTranslation();
  const [transfer, setTransfer] = useState<TicketTransfer | null>(null);
  const [failure, setFailure] = useState<'notFound' | 'error' | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState<TransferAction | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const posterFor = useEventPosters([transfer?.concertId]);

  useEffect(() => {
    const controller = new AbortController();
    getTransfer(transferId, controller.signal)
      .then((loaded) => !controller.signal.aborted && setTransfer(loaded))
      .catch((error) => {
        if (controller.signal.aborted || isRequestCanceled(error)) return;
        const status = error instanceof ApiClientError ? error.status : 0;
        setFailure(status === 404 || status === 403 ? 'notFound' : 'error');
      });
    return () => controller.abort();
  }, [transferId, attempt]);

  const decide = useCallback(
    async (action: TransferAction) => {
      if (busy) return;
      setBusy(action);
      setProblem(null);
      try {
        setTransfer(await decideTransfer(transferId, action));
      } catch (error) {
        setProblem(
          error instanceof ApiClientError && error.message
            ? error.message
            : t('customer:transferOffer_actionFailed'),
        );
        setAttempt((value) => value + 1);
      } finally {
        setBusy(null);
      }
    },
    [busy, t, transferId],
  );

  const backLink = { to: '/my-tickets', label: t('customer:ticketDetail_back') };

  if (failure) {
    return (
      <div className="wl-page" data-width="offer">
        <WalletHeader back={backLink} title={t('customer:transferOffer_title')} />
        <BuyerState
          tone={failure === 'error' ? 'error' : 'empty'}
          title={t(
            failure === 'error'
              ? 'customer:transferOffer_loadErrorTitle'
              : 'customer:transferOffer_notFoundTitle',
          )}
          actions={
            failure === 'error' ? (
              <Button
                icon={<RefreshCw size={17} aria-hidden="true" />}
                onClick={() => {
                  setFailure(null);
                  setAttempt((value) => value + 1);
                }}
              >
                {t('customer:myTicketsPage_thuLai')}
              </Button>
            ) : (
              <ButtonLink variant="primary" to="/my-tickets">
                {t('customer:ticketDetail_back')}
              </ButtonLink>
            )
          }
        >
          {t(
            failure === 'error'
              ? 'customer:transferOffer_loadErrorBody'
              : 'customer:transferOffer_notFoundBody',
          )}
        </BuyerState>
      </div>
    );
  }

  if (!transfer) {
    return (
      <div className="wl-page" data-width="offer">
        <WalletHeader back={backLink} title={t('customer:transferOffer_title')} />
        <DetailSkeleton rows={4} label={t('customer:transferOffer_loading')} />
      </div>
    );
  }

  const startsAt = transfer.eventDate ? Date.parse(transfer.eventDate) : NaN;
  const seat = seatDescription(transfer);
  const received = transfer.role === 'RECEIVED';
  const pending = transfer.status === 'PENDING';

  const status = transfer.status;
  const tag = pending
    ? t(received ? 'wallet:offer_tagReceived' : 'wallet:offer_tagSent')
    : t(`wallet:offer_status_${status}`);
  const ticketLine = [transfer.ticketTypeName, seat].filter(Boolean).join(' · ');
  const when = Number.isFinite(startsAt)
    ? [eventDateTime.format(startsAt), transfer.venueName].filter(Boolean).join(' · ')
    : (transfer.venueName ?? '');

  return (
    <div className="wl-page" data-width="offer">
      <section className="wl-offer" aria-labelledby="transfer-offer-title">
        <Poster wide src={posterFor(transfer.concertId)} title={transfer.concertTitle} />
        <div className="wl-offer-body">
          <StatusTag tone={pending ? 'info' : (finalTones[status] ?? 'neutral')}>{tag}</StatusTag>
          <h1 id="transfer-offer-title">
            {t(received ? 'wallet:offer_headlineReceived' : 'wallet:offer_headlineSent', {
              name: transfer.otherPartyName,
            })}
          </h1>
          {pending ? (
            <p className="wl-offer-lede">
              {received
                ? t('wallet:offer_bodyReceived')
                : t('customer:transferOffer_sentPending', { name: transfer.otherPartyName })}
              {received ? (
                <>
                  {' '}
                  {t('customer:transferOffer_expires', {
                    date: dateTime.format(new Date(transfer.expiresAt)),
                  })}
                </>
              ) : null}
            </p>
          ) : null}

          <div className="wl-offer-event">
            <h2>{transfer.concertTitle}</h2>
            {when ? (
              <span>
                {Number.isFinite(startsAt) ? (
                  <time dateTime={transfer.eventDate ?? undefined}>
                    {eventDateTime.format(startsAt)}
                  </time>
                ) : null}
                {Number.isFinite(startsAt) && transfer.venueName ? ' · ' : null}
                {transfer.venueName}
              </span>
            ) : null}
            {ticketLine ? <strong>{ticketLine}</strong> : null}
          </div>

          {problem ? (
            <Note tone="danger" role="alert">
              {problem}
            </Note>
          ) : null}

          {pending && received ? (
            <div className="wl-offer-actions">
              <Button
                variant="primary"
                icon={<Check size={18} aria-hidden="true" />}
                loading={busy === 'accept'}
                disabled={busy !== null}
                onClick={() => void decide('accept')}
              >
                {busy === 'accept'
                  ? t('customer:transferOffer_accepting')
                  : t('customer:transferOffer_accept')}
              </Button>
              <Button
                icon={<X size={18} aria-hidden="true" />}
                loading={busy === 'decline'}
                disabled={busy !== null}
                onClick={() => void decide('decline')}
              >
                {busy === 'decline'
                  ? t('customer:transferOffer_declining')
                  : t('customer:transferOffer_decline')}
              </Button>
            </div>
          ) : null}

          {pending && !received ? (
            <div className="wl-offer-actions">
              <Button
                loading={busy === 'cancel'}
                disabled={busy !== null}
                onClick={() => void decide('cancel')}
              >
                {busy === 'cancel'
                  ? t('customer:transfer_cancelling')
                  : t('customer:transfer_cancelAction')}
              </Button>
            </div>
          ) : null}

          {!pending ? (
            <Note tone={finalTones[status] ?? 'neutral'} role="status">
              <strong>
                {t(`customer:transferOffer_final_${status}_${transfer.role}`, {
                  name: transfer.otherPartyName,
                })}
              </strong>
            </Note>
          ) : null}

          {status === 'ACCEPTED' && received && transfer.newTicketId ? (
            <div className="wl-offer-actions">
              <ButtonLink
                variant="primary"
                to={`/my-tickets/${encodeURIComponent(transfer.newTicketId)}`}
              >
                {t('customer:transferOffer_viewTicket')}
              </ButtonLink>
            </div>
          ) : null}
        </div>
      </section>
    </div>
  );
}
