import { translate } from '../../../i18n';
import type { OrderTimelineEntry } from '../../../api/admin';
import type { TimelineItem } from '../../../components/ui';
import { formatAdminDateTime } from '../../../features/format/adminDateTime';
import { paymentProviderLabel } from '../../../features/format/adminLabels';
import { formatMoney } from '../../../data/formatters';
import { shortId } from '../../../features/orders/shortId';

const label = (key: string, options?: Record<string, unknown>) =>
  translate(`admin-orders:${key}`, options) as string;

function humanize(kind: string) {
  const text = kind.toLowerCase().replace(/_/g, ' ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function actorLabel(actor?: string) {
  if (!actor) return '';
  const who = /^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(actor)
    ? shortId(actor)
    : translate(`common:role_${actor}`, { defaultValue: actor });
  return label('timelineBy', { actor: who });
}

function describe(entry: OrderTimelineEntry, currencyCode: string) {
  const { kind, detail } = entry;
  let text = '';
  if (kind === 'PAYMENT_INITIATED' || kind === 'PAID') {
    text = detail ? paymentProviderLabel(detail) : '';
  } else if (kind === 'TICKETS_ISSUED') {
    const count = Number(/^(\d+)/.exec(detail ?? '')?.[1]);
    text = Number.isFinite(count) ? label('timelineTickets', { count }) : '';
  } else if (kind === 'TICKET_STATUS_CHANGED') {
    const match = /^(\S+) (\S+) -> (\S+?)(?:: ([\s\S]*))?$/.exec(detail ?? '');
    if (match) {
      text = label('timelineTicketChange', {
        ticket: match[1],
        from: label(`ticket_${match[2]}`, { defaultValue: match[2] }),
        to: label(`ticket_${match[3]}`, { defaultValue: match[3] }),
      });
      if (match[4]) text += ` ${label('timelineReason', { reason: match[4] })}`;
    }
  } else if (kind === 'REFUND_CASE') {
    const match = /^(\S+) (\d+(?:\.\d+)?)$/.exec(detail ?? '');
    if (match)
      text = label('timelineRefund', {
        state: label(`payState_${match[1]}`, { defaultValue: match[1] }),
        amount: formatMoney(Number(match[2]), currencyCode),
      });
  } else if (kind === 'TICKET_EMAIL_RESENT') {
    text = detail ? label('timelineReason', { reason: detail }) : '';
  } else if (kind === 'EMAIL') {
    text = detail ? label(`delivery_${detail}`, { defaultValue: detail }) : '';
  }
  return [text, actorLabel(entry.actor)].filter(Boolean).join(' · ');
}

function tone(entry: OrderTimelineEntry): TimelineItem['tone'] {
  switch (entry.kind) {
    case 'PAID':
      return 'success';
    case 'REFUNDED':
    case 'REFUND_CASE':
      return 'info';
    case 'TICKET_STATUS_CHANGED':
      return 'warning';
    case 'TICKET_EMAIL_RESENT':
      return 'info';
    case 'EMAIL':
      return entry.detail === 'FAILED' ? 'danger' : 'neutral';
    default:
      return 'neutral';
  }
}

export function timelineItems(entries: OrderTimelineEntry[], currencyCode = 'VND'): TimelineItem[] {
  return entries.map((entry, index) => ({
    id: `${index}-${entry.kind}`,
    title: label(`timeline_${entry.kind}`, { defaultValue: humanize(entry.kind) }),
    description: describe(entry, currencyCode) || undefined,
    time: formatAdminDateTime(entry.at),
    dateTime: entry.at,
    tone: tone(entry),
  }));
}

/** Entries that record a manual change: ticket status changes and refund cases. */
export function auditEntries(entries: OrderTimelineEntry[]) {
  return entries.filter(
    (entry) => entry.kind === 'TICKET_STATUS_CHANGED' || entry.kind === 'REFUND_CASE',
  );
}
