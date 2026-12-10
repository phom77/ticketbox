import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, Loader2 } from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { isRequestCanceled } from '../../api/client';
import type { Order } from '../../api/orders';
import { ButtonLink, ResultPanel, type BadgeTone } from '../../components/audience';
import { formatMoney } from '../../data/formatters';
import { BookingHeader } from './BookingHeader';
import { providerName } from './providerName';
import { useBuyerLinks } from '../../features/ticket/buyerInformation';
import { clearPendingPayment } from '../../features/ticket/checkoutPayment';
import {
  confirmationPath,
  pollOrderOutcome,
  type OrderSnapshot,
} from '../../features/ticket/orderOutcome';
import './PurchaseCheckout.css';

const resultCopy = {
  checking: {
    title: 'customer:orderOutcome_confirmingTitle',
    body: 'customer:orderOutcome_checkingBody',
    canCheckOrder: true,
  },
  waiting: {
    title: 'customer:orderOutcome_confirmingTitle',
    body: 'customer:orderOutcome_waitingBody',
    canCheckOrder: true,
  },
  verifying: {
    title: 'customer:orderOutcome_confirmingTitle',
    body: 'customer:orderOutcome_verifyingBody',
    canCheckOrder: true,
  },
  expired: {
    title: 'customer:orderOutcome_expiredTitle',
    body: 'customer:orderOutcome_checkHistoryBody',
    canCheckOrder: false,
  },
  expiredPending: {
    title: 'customer:orderOutcome_deadlinePassedTitle',
    body: 'customer:orderOutcome_expiredPendingBody',
    canCheckOrder: false,
  },
  closed: {
    title: 'customer:orderOutcome_closedTitle',
    body: 'customer:orderOutcome_checkHistoryBody',
    canCheckOrder: false,
  },
  review: {
    title: 'customer:orderOutcome_reviewTitle',
    body: 'customer:orderOutcome_reviewBody',
    canCheckOrder: false,
  },
  unavailable: {
    title: 'customer:orderOutcome_unavailableTitle',
    body: 'customer:orderOutcome_unavailableBody',
    canCheckOrder: true,
  },
  missing: {
    title: 'customer:orderOutcome_missingTitle',
    body: 'customer:orderOutcome_missingBody',
    canCheckOrder: false,
  },
} as const;

type Result = keyof typeof resultCopy;

type ResultStep =
  | { kind: 'confirmed' }
  | { kind: 'checkout'; failed: boolean }
  | { kind: 'show'; result: Result }
  | { kind: 'wait'; result: Result };

/** Maps the shared order outcome to this page's screens; `wait` keeps polling. */
function resultStep({ outcome, payment }: OrderSnapshot, awaitingSession: boolean): ResultStep {
  switch (outcome.kind) {
    case 'paid':
      return { kind: 'confirmed' };
    case 'failed':
      return { kind: 'checkout', failed: true };
    case 'verifying':
      return { kind: 'wait', result: 'verifying' };
    case 'payable':
      // A session that was still being created can be continued from checkout.
      return awaitingSession &&
        (payment?.attemptState === 'CREATED' ||
          (payment?.attemptState === 'READY' && payment.paymentUrl))
        ? { kind: 'checkout', failed: false }
        : { kind: 'wait', result: 'waiting' };
    default:
      return { kind: 'show', result: outcome.kind };
  }
}

export function PaymentResultPage() {
  const [searchParams] = useSearchParams();
  const orderId = searchParams.get('orderId') ?? searchParams.get('vnp_TxnRef');
  return (
    <PaymentResult
      key={orderId}
      orderId={orderId}
      awaitingSession={searchParams.get('pending') === 'true'}
    />
  );
}

function PaymentResult({
  orderId,
  awaitingSession,
}: {
  orderId: string | null;
  awaitingSession: boolean;
}) {
  const { t } = useTranslation();
  const { supportUrl } = useBuyerLinks();
  const navigate = useNavigate();
  const [result, setResult] = useState<Result>(orderId ? 'checking' : 'missing');
  const [verifiedOrder, setVerifiedOrder] = useState<Order>();

  useEffect(() => {
    if (!orderId) return;

    const controller = new AbortController();
    const { signal } = controller;
    const checkout = `/checkout?orderId=${encodeURIComponent(orderId)}`;

    async function confirmPayment(id: string) {
      try {
        // The provider's browser return identifies the order. Only the order API confirms it was paid.
        const final = await pollOrderOutcome(id, {
          attempts: 15,
          intervalMs: 2_000,
          signal,
          onSnapshot: ({ order }) => setVerifiedOrder(order),
          isFinal: (snapshot) => {
            const step = resultStep(snapshot, awaitingSession);
            if (step.kind === 'wait') setResult(step.result);
            return step.kind !== 'wait';
          },
        });
        if (signal.aborted) return;
        if (!final) {
          setResult('unavailable');
          return;
        }
        if (final.outcome.settled) clearPendingPayment(final.order.id);
        const step = resultStep(final, awaitingSession);
        if (step.kind === 'confirmed') {
          navigate(confirmationPath(final.order.id), { replace: true });
        } else if (step.kind === 'checkout') {
          navigate(step.failed ? `${checkout}&payment=failed` : checkout, { replace: true });
        } else {
          setResult(step.result);
        }
      } catch (error) {
        if (!signal.aborted && !isRequestCanceled(error)) setResult('unavailable');
      }
    }

    void confirmPayment(orderId);
    return () => controller.abort();
  }, [navigate, orderId, awaitingSession]);

  const copy = resultCopy[result];
  const checkOrderPath = orderId ? '/checkout?orderId=' + encodeURIComponent(orderId) : null;
  const canCheckOrder = copy.canCheckOrder && checkOrderPath && verifiedOrder?.id;
  const inProgress = result === 'checking' || result === 'waiting' || result === 'verifying';
  const needsSupport =
    result === 'review' || result === 'unavailable' || result === 'expiredPending';

  const tone: BadgeTone = inProgress
    ? 'info'
    : result === 'expired' ||
        result === 'expiredPending' ||
        result === 'review' ||
        result === 'unavailable'
      ? 'warning'
      : 'neutral';
  const current = result === 'waiting' ? 1 : 0;
  const steps = [
    t('customer:checkout2_stepPayment'),
    t('customer:checkout2_stepOrder'),
    t('customer:checkout2_stepTickets'),
  ];

  return (
    <section className="pr-page">
      <BookingHeader variant="title" titleAs="p" title={t('purchase:paymentStatusTitle')} />
      {/* Announce only the outcome as it changes, not the whole panel with its steps and links. */}
      <p className="sr-only" role="status">
        {t(copy.title)} {t(copy.body)}
      </p>
      <div>
        <ResultPanel
          tone={tone}
          icon={inProgress ? <Loader2 className="aud-spin" aria-hidden="true" /> : undefined}
          title={t(copy.title)}
          facts={
            verifiedOrder
              ? [
                  ...(verifiedOrder.referenceCode
                    ? [
                        {
                          label: t('customer:checkoutPage_orderReference'),
                          value: <span className="aud-mono-md">{verifiedOrder.referenceCode}</span>,
                        },
                      ]
                    : []),
                  {
                    label: t('purchase:resultEvent'),
                    value: verifiedOrder.performanceTitle ?? verifiedOrder.concertTitle,
                  },
                  ...(verifiedOrder.provider
                    ? [
                        {
                          label: t('purchase:resultMethod'),
                          value: providerName(verifiedOrder.provider),
                        },
                      ]
                    : []),
                  {
                    label: t('purchase:resultAmount'),
                    value: formatMoney(verifiedOrder.totalAmount, verifiedOrder.currency),
                  },
                ]
              : undefined
          }
          actions={
            inProgress ? undefined : (
              <>
                {canCheckOrder && (
                  <ButtonLink variant="primary" to={checkOrderPath}>
                    {t('customer:orderOutcome_returnToPayment')}
                  </ButtonLink>
                )}
                <ButtonLink variant={canCheckOrder ? 'secondary' : 'primary'} to="/account/orders">
                  {t('customer:orderOutcome_viewOrderHistory')}
                </ButtonLink>
              </>
            )
          }
        >
          <>
            <p>{t(copy.body)}</p>
            {inProgress ? (
              <>
                <p className="pr-note">{t('customer:checkout2_processingLead')}</p>
                <ol className="pr-steps" aria-label={t('customer:checkout2_stepsLabel')}>
                  {steps.map((label, index) => (
                    <li
                      key={label}
                      data-state={
                        index < current ? 'done' : index === current ? 'current' : undefined
                      }
                    >
                      <span className="pr-step-marker" aria-hidden="true">
                        {index < current ? <Check size={14} strokeWidth={3} /> : index + 1}
                      </span>
                      <span>{label}</span>
                      {index < current && (
                        <span className="sr-only"> {t('customer:checkout2_stepDone')}</span>
                      )}
                      {index === current && (
                        <span className="sr-only"> {t('customer:checkout2_stepCurrent')}</span>
                      )}
                    </li>
                  ))}
                </ol>
                <p className="pr-note">{t('customer:checkout2_emailLater')}</p>
              </>
            ) : null}
            {needsSupport && (
              <p className="pr-note">
                {t('customer:checkout2_emailLater')}{' '}
                {verifiedOrder?.referenceCode
                  ? t('customer:checkout2_supportHelp', { reference: verifiedOrder.referenceCode })
                  : t('customer:checkout2_supportHelpNoRef')}{' '}
                {supportUrl && (
                  <a href={supportUrl} target="_blank" rel="noreferrer">
                    {t('customer:checkout2_supportLink')}
                  </a>
                )}
              </p>
            )}
          </>
        </ResultPanel>
      </div>
    </section>
  );
}
