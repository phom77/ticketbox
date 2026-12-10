import { Maximize2 } from 'lucide-react';
import type { ReactNode } from 'react';
import { Badge } from './Badge';
import { Mono } from './Mono';
import type { BadgeTone } from './statusTones';
import './blocks.css';

/**
 * A ticket as a card: event, date, venue, the seat, the reference code and a status, with a slot for the
 * QR code and an optional action to show it full screen. The caller supplies translated labels and the
 * QR element; the pass never invents seat data (omit `seat` for general admission).
 */
export function TicketPass({
  eventTitle,
  date,
  venue,
  seat,
  seatLabels,
  referenceLabel,
  referenceCode,
  status,
  qr,
  qrCaption,
  action,
  headingLevel = 2,
  className,
}: {
  eventTitle: string;
  /** The formatted date and time. */
  date: ReactNode;
  venue: ReactNode;
  seat?: { section?: string | null; row?: string | null; seat?: string | null };
  seatLabels?: { section: string; row: string; seat: string };
  referenceLabel: string;
  referenceCode: string;
  status: { label: string; tone: BadgeTone };
  /** The QR image or canvas. It renders on a light surface so scanners can read it in dark mode. */
  qr?: ReactNode;
  /** Shown under the QR, for example "Show this at the entrance". */
  qrCaption?: ReactNode;
  action?: { label: string; onClick: () => void };
  headingLevel?: 2 | 3;
  className?: string;
}) {
  const Heading = `h${headingLevel}` as 'h2' | 'h3';
  const seatParts =
    seat && seatLabels
      ? (
          [
            [seatLabels.section, seat.section],
            [seatLabels.row, seat.row],
            [seatLabels.seat, seat.seat],
          ] as const
        ).filter(([, value]) => value)
      : [];
  return (
    <article className={['aud-ticket-pass', className].filter(Boolean).join(' ')}>
      <header className="aud-ticket-pass-head">
        <Heading className="aud-ticket-pass-title">{eventTitle}</Heading>
        <Badge tone={status.tone}>{status.label}</Badge>
      </header>
      <div className="aud-ticket-pass-meta">
        <p>{date}</p>
        <p>{venue}</p>
      </div>
      {seatParts.length ? (
        <dl className="aud-ticket-pass-seat">
          {seatParts.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      <div className="aud-ticket-pass-qr-wrap">
        <div className="aud-ticket-pass-qr">{qr}</div>
        {qrCaption ? <p>{qrCaption}</p> : null}
      </div>
      <p className="aud-ticket-pass-reference">
        <span>{referenceLabel}</span>
        <Mono>{referenceCode}</Mono>
      </p>
      {action ? (
        <button type="button" className="aud-button aud-button-secondary" onClick={action.onClick}>
          <Maximize2 size={16} aria-hidden="true" />
          <span>{action.label}</span>
        </button>
      ) : null}
    </article>
  );
}
