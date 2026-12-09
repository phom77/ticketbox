import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import { ApiClientError, isRequestCanceled } from '../../api/client';
import { getEventOptions, type EventOptions } from '../../api/refundRequests';
import { BuyerState } from '../../components/audience';
import { DetailSkeleton } from '../../components/audience';
import { Button, ButtonLink, Card, type BadgeTone } from '../../components/audience';
import { dateFormatter } from '../../data/formatters';
import { formatPrice } from '../../features/price/price';
import { useAuth } from '../../features/auth/AuthContext';
import { hasKeptTicket, keepTicket, refundStageKey } from '../../features/refund/refundRequest';
import { RefundRequestPanel } from './RefundRequestPanel';
import { Note, StatusTag, WalletHeader } from './WalletParts';
import './wallet.css';

const stageTones: Record<string, BadgeTone> = {
  PENDING: 'warning',
  APPROVED: 'info',
  REFUNDED: 'success',
};
const dateTime = dateFormatter({ dateStyle: 'full', timeStyle: 'short' });

export function EventOptionsPage() {
  const { user } = useAuth();
  const { eventId = '' } = useParams();
  return user ? (
    <EventOptionsView key={user.id + ':' + eventId} eventId={eventId} userId={user.id} />
  ) : null;
}

function EventOptionsView({ eventId, userId }: { eventId: string; userId: string }) {
  const { t } = useTranslation();
  const [options, setOptions] = useState<EventOptions | null>(null);
  const [failure, setFailure] = useState<'notFound' | 'error' | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [kept, setKept] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    getEventOptions(eventId, controller.signal)
      .then((loaded) => {
        if (controller.signal.aborted) return;
        setOptions(loaded);
        setKept(
          hasKeptTicket(window.localStorage, userId, eventId, loaded.disruption.newEventDate),
        );
      })
      .catch((error) => {
        if (controller.signal.aborted || isRequestCanceled(error)) return;
        const status = error instanceof ApiClientError ? error.status : 0;
        setFailure(status === 404 || status === 403 ? 'notFound' : 'error');
      });
    return () => controller.abort();
  }, [eventId, userId, attempt]);

  const backLink = { to: '/my-tickets', label: t('customer:refundOptions_back') };

  if (failure) {
    return (
      <div className="wl-page" data-width="narrow">
        <WalletHeader back={backLink} title={t('customer:refundOptions_noneTitle')} />
        <BuyerState
          tone={failure === 'error' ? 'error' : 'empty'}
          title={t(
            failure === 'error'
              ? 'customer:refundOptions_errorTitle'
              : 'customer:refundOptions_noneTitle',
          )}
          actions={
            failure === 'error' ? (
              <Button
                onClick={() => {
                  setFailure(null);
                  setAttempt((value) => value + 1);
                }}
              >
                {t('customer:profilePage_thuLai')}
              </Button>
            ) : (
              <ButtonLink variant="primary" to="/my-tickets">
                {t('customer:refundOptions_back')}
              </ButtonLink>
            )
          }
        >
          {t(
            failure === 'error'
              ? 'customer:refundOptions_errorBody'
              : 'customer:refundOptions_noneBody',
          )}
        </BuyerState>
      </div>
    );
  }
  if (!options) {
    return (
      <div className="wl-page" data-width="narrow">
        <WalletHeader back={backLink} title={t('wallet:options_pageTitle')} />
        <DetailSkeleton rows={3} label={t('customer:refundOptions_loading')} />
      </div>
    );
  }

  const { disruption } = options;
  const cancelled = disruption.kind === 'CANCEL';
  const newDate = disruption.newEventDate ? dateTime.format(new Date(disruption.newEventDate)) : '';

  return (
    <div className="wl-page" data-width="narrow">
      <WalletHeader
        back={backLink}
        title={t('customer:refundOptions_title', { event: disruption.concertTitle })}
        badges={
          <StatusTag tone={cancelled ? 'danger' : 'warning'}>
            {t(cancelled ? 'wallet:options_cancelledBadge' : 'wallet:options_postponedBadge')}
          </StatusTag>
        }
        description={
          cancelled
            ? t('customer:refundOptions_cancelledIntro')
            : t('customer:refundOptions_postponedIntro', { date: newDate })
        }
      />

      {!cancelled ? (
        <Card
          title={t('customer:refundOptions_keepTitle')}
          description={t('customer:refundOptions_keepBody', { date: newDate })}
        >
          {kept ? (
            <Note tone="success" role="status">
              {t('customer:refundOptions_kept')}
            </Note>
          ) : (
            <div className="wl-actions">
              <Button
                variant="primary"
                onClick={() => {
                  keepTicket(window.localStorage, userId, eventId, disruption.newEventDate);
                  setKept(true);
                }}
              >
                {t('customer:refundOptions_keep')}
              </Button>
            </div>
          )}
        </Card>
      ) : null}

      <ul className="wl-list" aria-label={t('customer:refundOptions_orders')}>
        {options.orders.map((order) => (
          <li key={order.orderId} className="wl-order wl-order-stack">
            <div className="wl-order-ref">
              <strong>
                {t('customer:profilePage_order')} {order.referenceCode ?? order.orderId}
              </strong>
              <span>{formatPrice(order.amount, order.currency)}</span>
            </div>
            {cancelled ? (
              <Note
                tone={stageTones[order.refundStage] ?? 'neutral'}
                role="status"
                title={t(refundStageKey(order.refundStage))}
              >
                {t(`customer:refundOptions_stageHelp_${order.refundStage}`)}
              </Note>
            ) : (
              <RefundRequestPanel orderId={order.orderId} concertId={eventId} heading="h2" />
            )}
            <div className="wl-actions">
              <ButtonLink to={`/account/orders/${encodeURIComponent(order.orderId)}`}>
                {t('customer:refundOptions_viewOrder')}
              </ButtonLink>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
