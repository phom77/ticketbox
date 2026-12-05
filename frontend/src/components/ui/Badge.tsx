import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { statusTones, type BadgeTone, type LifecycleStatus, type SalesStatus } from './statusTones';

/** A status pill. Tone comes from statusTones for lifecycle and sales words; never pick colours per page. */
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
    <span className="tb-badge" data-tone={tone}>
      {dot ? <span className="tb-badge-dot" aria-hidden="true" /> : null}
      {children}
    </span>
  );
}

export function LifecycleBadge({ status }: { status: LifecycleStatus }) {
  const { t } = useTranslation('admin-ui');
  return (
    <Badge tone={statusTones[status]} dot={status === 'LIVE'}>
      {t(`admin-ui:lifecycle_${status}`)}
    </Badge>
  );
}

export function SalesBadge({ status }: { status: SalesStatus }) {
  const { t } = useTranslation('admin-ui');
  return <Badge tone={statusTones[status]}>{t(`admin-ui:sales_${status}`)}</Badge>;
}

/** A small numeric pill, for waiting counts in navigation and tabs. Hidden when the count is 0. */
export function CountBadge({
  count,
  tone = 'neutral',
  max = 99,
  label,
}: {
  count: number | undefined;
  tone?: BadgeTone;
  max?: number;
  /** Screen-reader text, for example "14 waiting". */
  label?: string;
}) {
  if (!count) return null;
  return (
    <span className="tb-count" data-tone={tone}>
      <span aria-hidden={label ? true : undefined}>{count > max ? `${max}+` : count}</span>
      {label ? <span className="sr-only">{label}</span> : null}
    </span>
  );
}
