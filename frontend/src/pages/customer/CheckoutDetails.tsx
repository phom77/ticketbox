import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { dateFormatter } from '../../data/formatters';
import { PurchaseProgress, type PurchaseStep } from '../../components/audience';
import { ResultPanel } from '../../components/audience';
import type { BadgeTone } from '../../components/audience';
import './PurchaseCheckout.css';

const eventTime = dateFormatter({ dateStyle: 'medium', timeStyle: 'short' });

export function CheckoutEventTime({ date, venue }: { date?: string; venue?: string }) {
  const timestamp = date ? Date.parse(date) : NaN;
  const start = Number.isFinite(timestamp) ? new Date(timestamp) : null;
  if (!start && !venue) return null;

  return (
    <>
      {start && <time dateTime={date}>{eventTime.format(start)}</time>}
      {start && venue ? ' · ' : null}
      {venue}
    </>
  );
}

export function CheckoutOrderReference({ code }: { code?: string | null }) {
  const { t } = useTranslation();
  if (!code) return null;
  return (
    <p className="co-reference">
      <span>{t('customer:checkoutPage_orderReference')}</span> <b>{code}</b>
    </p>
  );
}

/** A full-page status of the checkout steps: restoring an order, an order that cannot continue, no selection. */
export function CheckoutStatusPanel({
  title,
  body,
  referenceCode,
  announce,
  step,
  tone = 'info',
  children,
}: {
  title: string;
  body: string;
  referenceCode?: string | null;
  announce?: boolean;
  /** The purchase step this status belongs to, shown as progress above the message. */
  step?: PurchaseStep;
  tone?: BadgeTone;
  children?: ReactNode;
}) {
  const { t } = useTranslation();
  const panel = (
    <ResultPanel
      tone={tone}
      title={title}
      facts={
        referenceCode
          ? [{ label: t('customer:checkoutPage_orderReference'), value: referenceCode }]
          : undefined
      }
      actions={children}
    >
      {body}
    </ResultPanel>
  );
  return (
    <section className="co-status-page">
      {step ? <PurchaseProgress current={step} /> : null}
      {announce ? <div role="status">{panel}</div> : panel}
    </section>
  );
}
