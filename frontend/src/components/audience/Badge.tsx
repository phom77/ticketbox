import type { ReactNode } from 'react';
import type { BadgeTone } from './statusTones';

export type { BadgeTone };

/** A status tag (On sale, Coming soon, Sold out, Paused): small uppercase label on a tonal container. */
export function Badge({
  tone = 'neutral',
  dot = false,
  children,
}: {
  tone?: BadgeTone;
  /** A leading dot, for "live" style states. */
  dot?: boolean;
  children: ReactNode;
}) {
  return (
    <span className="aud-badge" data-tone={tone}>
      {dot ? <span className="aud-badge-dot" aria-hidden="true" /> : null}
      {children}
    </span>
  );
}

/** The mockups call it a tag; same component. */
export const Tag = Badge;

/** A small numeric pill for tabs. Hidden when the count is 0. */
export function CountBadge({
  count,
  tone = 'neutral',
  max = 99,
  label,
}: {
  count: number | undefined;
  tone?: BadgeTone;
  max?: number;
  /** Screen-reader text, for example "3 unread". */
  label?: string;
}) {
  if (!count) return null;
  return (
    <span className="aud-count" data-tone={tone}>
      <span aria-hidden={label ? true : undefined}>{count > max ? `${max}+` : count}</span>
      {label ? <span className="sr-only">{label}</span> : null}
    </span>
  );
}
