import type { ReactNode } from 'react';
import { formatMoney } from '../../data/formatters';
import './blocks.css';

export type OrderSummaryLine = {
  id: string;
  label: ReactNode;
  /** Secondary text such as the seat or the ticket type. */
  detail?: ReactNode;
  quantity?: number;
  /** The line amount in the order currency (unit price times quantity). */
  amount: number;
};

/**
 * Lines, an optional subtotal and the total of an order. TicketBox charges no fees, so the total is the
 * sum of the lines and there is deliberately no way to add a fee row; `allInNote` says so.
 */
export function OrderSummary({
  title,
  lines,
  total,
  subtotalLabel,
  totalLabel,
  allInNote,
  currency = 'VND',
  headingLevel = 2,
  className,
}: {
  title: ReactNode;
  lines: OrderSummaryLine[];
  /** Defaults to the sum of the lines. */
  total?: number;
  /** When set, a subtotal row (the sum of the lines) is shown above the total. */
  subtotalLabel?: ReactNode;
  totalLabel: ReactNode;
  allInNote?: ReactNode;
  currency?: string;
  headingLevel?: 2 | 3;
  className?: string;
}) {
  const Heading = `h${headingLevel}` as 'h2' | 'h3';
  const sum = lines.reduce((acc, line) => acc + line.amount, 0);
  return (
    <section className={['aud-order-summary', className].filter(Boolean).join(' ')}>
      <Heading className="aud-order-summary-title">{title}</Heading>
      <ul className="aud-order-summary-lines">
        {lines.map((line) => (
          <li key={line.id}>
            <span className="aud-order-summary-label">
              <span>
                {line.label}
                {line.quantity && line.quantity > 1 ? <span> × {line.quantity}</span> : null}
              </span>
              {line.detail ? <small>{line.detail}</small> : null}
            </span>
            <span className="aud-order-summary-amount">{formatMoney(line.amount, currency)}</span>
          </li>
        ))}
      </ul>
      {subtotalLabel ? (
        <p className="aud-order-summary-row">
          <span>{subtotalLabel}</span>
          <span className="aud-order-summary-amount">{formatMoney(sum, currency)}</span>
        </p>
      ) : null}
      <p className="aud-order-summary-row aud-order-summary-total">
        <span>{totalLabel}</span>
        <strong className="aud-order-summary-amount">{formatMoney(total ?? sum, currency)}</strong>
      </p>
      {allInNote ? <p className="aud-order-summary-note">{allInNote}</p> : null}
    </section>
  );
}
