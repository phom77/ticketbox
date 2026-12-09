import type { ReactNode } from 'react';
import type { BadgeTone } from '../../components/audience';
import './wallet.css';

/**
 * The entry pass of one ticket (the mockup's mobile pass): a cobalt head with the ticket type and event,
 * a dark strip with the seat, the QR code, the code in mono and the pass actions. Seat parts that the
 * ticket does not have (general admission) are left out, never invented.
 */
export function WalletPass({
  kicker,
  title,
  status,
  seat,
  seatLabels,
  qr,
  caption,
  code,
  codeLabel,
  when,
  actions,
}: {
  kicker: string;
  title: string;
  status: { label: string; tone: BadgeTone };
  seat: { section?: string | null; row?: string | null; seat?: string | null };
  seatLabels: { section: string; row: string; seat: string };
  qr: ReactNode;
  caption?: string;
  code: string;
  codeLabel: string;
  when?: ReactNode;
  actions?: ReactNode;
}) {
  const parts = (
    [
      [seatLabels.section, seat.section],
      [seatLabels.row, seat.row],
      [seatLabels.seat, seat.seat],
    ] as const
  ).filter(([, value]) => value);
  return (
    <article className="wl-pass">
      <header className="wl-pass-head">
        <div>
          <span className="wl-pass-kicker">{kicker}</span>
          <h1>{title}</h1>
        </div>
        <span className="wl-pass-status" data-tone={status.tone}>
          {status.label}
        </span>
      </header>
      {parts.length ? (
        <dl className="wl-pass-seat">
          {parts.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      <div className="wl-pass-body">
        <div className="wl-pass-qr">{qr}</div>
        {caption ? <p className="wl-pass-caption">{caption}</p> : null}
        <p className="wl-mono wl-pass-code">
          <span className="sr-only">{codeLabel} </span>
          {code}
        </p>
        {when ? <p className="wl-pass-when">{when}</p> : null}
        {actions ? <div className="wl-pass-actions">{actions}</div> : null}
      </div>
    </article>
  );
}
