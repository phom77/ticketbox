import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { numberFormatter } from '../../data/formatters';
import type { BadgeTone } from './statusTones';

export type CardAccent = 'green' | 'orange' | 'teal' | 'violet' | 'blue';

const percent = numberFormatter({ style: 'percent', maximumFractionDigits: 1 });

/**
 * A headline number. `change` is the fractional change against the previous period (0.12 is +12%);
 * null means there is nothing to compare with. `lowerIsBetter` flips the colour for measures like refunds.
 */
export function KpiCard({
  label,
  value,
  icon,
  change,
  lowerIsBetter,
  hint,
  accent,
  compact,
}: {
  label: string;
  value: ReactNode;
  icon?: ReactNode;
  /** Icon beside the text and tighter padding, for dashboards that fit one screen. */
  compact?: boolean;
  /** Tints the icon chip. Pick one per KPI so a row reads at a glance; status colours stay on badges. */
  accent?: CardAccent;
  change?: number | null;
  lowerIsBetter?: boolean;
  hint?: ReactNode;
}) {
  const { t } = useTranslation('admin-ui');
  let delta: ReactNode = null;
  if (change !== undefined) {
    if (change === null || !Number.isFinite(change)) {
      delta = <span className="tb-kpi-delta">{t('admin-ui:kpi_noPrevious')}</span>;
    } else {
      const rounded = Math.round(Math.abs(change) * 1000) / 1000;
      const direction = rounded === 0 ? 'flat' : change > 0 ? 'up' : 'down';
      const outcome =
        direction === 'flat' ? 'flat' : (direction === 'up') !== !!lowerIsBetter ? 'good' : 'bad';
      const text = percent.format(rounded);
      const Icon =
        direction === 'up' ? ArrowUpRight : direction === 'down' ? ArrowDownRight : Minus;
      delta = (
        <span className="tb-kpi-delta" data-outcome={outcome}>
          <Icon size={14} aria-hidden="true" />
          <span aria-hidden="true">{direction === 'flat' ? '0%' : text}</span>
          <span className="sr-only">
            {direction === 'flat'
              ? t('admin-ui:kpi_flat')
              : t(direction === 'up' ? 'admin-ui:kpi_up' : 'admin-ui:kpi_down', { value: text })}
          </span>
        </span>
      );
    }
  }
  return (
    <div className="tb-kpi" data-accent={accent} data-compact={compact ? '' : undefined}>
      {icon ? (
        <span className="tb-kpi-icon" aria-hidden="true">
          {icon}
        </span>
      ) : null}
      <span className="tb-kpi-label">{label}</span>
      <span className="tb-kpi-value-row">
        <strong className="tb-kpi-value">{value}</strong>
        {delta}
      </span>
      {hint ? <small className="tb-kpi-hint">{hint}</small> : null}
    </div>
  );
}

/** A label and a large value on an inset sub-card, for impact previews and summary figures. */
export function StatTile({
  label,
  value,
  tone,
  meta,
  accent,
}: {
  label: string;
  value: ReactNode;
  tone?: BadgeTone;
  accent?: CardAccent;
  meta?: ReactNode;
}) {
  return (
    <div className="tb-stat" data-tone={tone} data-accent={accent}>
      <span className="tb-stat-label">{label}</span>
      <strong className="tb-stat-value">{value}</strong>
      {meta ? <small className="tb-stat-meta">{meta}</small> : null}
    </div>
  );
}
