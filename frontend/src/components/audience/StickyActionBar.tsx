import type { ReactNode } from 'react';
import './blocks.css';

/**
 * The total and the one primary action of a purchase step. On narrow, tall viewports it docks to the
 * bottom of the screen (the page keeps room to scroll and focus); on short ones it stays in the page flow.
 * Put it inside a page with `data-has-action-bar` on the page container to reserve the clearance.
 */
export function StickyActionBar({
  label,
  total,
  note,
  children,
  className,
}: {
  /** What the total counts, for example "2 tickets". */
  label?: ReactNode;
  /** The formatted total. It is a polite live region, so changes are announced. */
  total: ReactNode;
  /** Small print under the total, such as the all-in price note. */
  note?: ReactNode;
  /** The primary action. */
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={['aud-action-bar', className].filter(Boolean).join(' ')}>
      <div className="aud-action-bar-total">
        {label ? <span>{label}</span> : null}
        <strong aria-live="polite">{total}</strong>
        {note ? <small>{note}</small> : null}
      </div>
      <div className="aud-action-bar-action">{children}</div>
    </div>
  );
}
