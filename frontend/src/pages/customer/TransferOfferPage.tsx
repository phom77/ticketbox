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
import { BuyerState } from '../../components/feedback/BuyerState';
import { DetailSkeleton } from '../../components/feedback/Skeleton';
import {
  Button,
  ButtonLink,
  DescriptionList,
  PageHeader,
  type BadgeTone,
} from '../../components/ui';
import { dateFormatter } from '../../data/formatters';
import { useAuth } from '../../features/auth/AuthContext';
import { useEventPosters } from '../../features/event/useEventPosters';
import { seatDescription } from '../../features/performance/checkoutPresentation';
import { Note, Poster } from './WalletParts';
import './wallet.css';

const eventDateTime = dateFormatter({ dateStyle: 'full', timeStyle: 'short' });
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
      <div className="wl-page" data-width="narrow">
        <PageHeader back={backLink} title={t('customer:transferOffer_title')} />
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
      <div className="wl-page" data-width="narrow">
        <PageHeader back={backLink} title={t('customer:transferOffer_title')} />
        <DetailSkeleton rows={4} label={t('customer:transferOffer_loading')} />
      </div>
    );
  }

  const startsAt = transfer.eventDate ? Date.parse(transfer.eventDate) : NaN;
  const seat = seatDescription(transfer);
  const received = transfer.role === 'RECEIVED';
  const pending = transfer.status === 'PENDING';

  return (
    <div className="wl-page" data-width="narrow">
      <PageHeader
        back={backLink}
        title={t('customer:transferOffer_title')}
        description={
          pending
            ? received
              ? t('customer:transferOffer_expires', {
                  date: dateTime.format(new Date(transfer.expiresAt)),
                })
              : t('customer:transferOffer_sentPending', { name: transfer.otherPartyName })
            : undefined
        }
      />

      <section className="wl-offer" aria-labelledby="transfer-offer-event">
        <div className="wl-offer-head">
          <Poster src={posterFor(transfer.concertId)} title={transfer.concertTitle} />
          <h2 className="wl-group-title" id="transfer-offer-event">
            {transfer.concertTitle}
          </h2>
        </div>
        <DescriptionList
          items={[
            {
              label: t('customer:myTicketsPage_eventDate'),
              hidden: !Number.isFinite(startsAt),
              value: Number.isFinite(startsAt) ? (
                <time dateTime={transfer.eventDate ?? undefined}>
                  {eventDateTime.format(startsAt)}
                </time>
              ) : null,
            },
            {
              label: t('customer:myTicketsPage_venue'),
              hidden: !transfer.venueName,
              value: transfer.venueName,
            },
            {
              label: t('customer:ticketDetail_ticketType'),
              hidden: !transfer.ticketTypeName,
              value: transfer.ticketTypeName,
            },
            {
              label: t(
                transfer.rowLabel && transfer.seatLabel
                  ? 'customer:ticketDetail_seat'
                  : 'customer:ticketDetail_section',
              ),
              hidden: !seat,
              value: seat,
            },
            {
              label: t(
                received ? 'customer:transferOffer_fromLabel' : 'customer:transferOffer_toLabel',
              ),
              value: transfer.otherPartyName,
            },
          ]}
        />

        {problem ? (
          <Note tone="danger" role="alert">
            {problem}
          </Note>
        ) : null}

        {pending && received ? (
          <div className="wl-actions">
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
          <div className="wl-actions">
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
          <Note tone={finalTones[transfer.status] ?? 'neutral'} role="status">
            <strong>
              {t(`customer:transferOffer_final_${transfer.status}_${transfer.role}`, {
                name: transfer.otherPartyName,
              })}
            </strong>
          </Note>
        ) : null}

        {transfer.status === 'ACCEPTED' && received && transfer.newTicketId ? (
          <div className="wl-actions">
            <ButtonLink
              variant="primary"
              to={`/my-tickets/${encodeURIComponent(transfer.newTicketId)}`}
            >
              {t('customer:transferOffer_viewTicket')}
            </ButtonLink>
          </div>
        ) : null}
      </section>
    </div>
  );
}
