import './admin-ui.css';
import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { numberFormatter } from '../../data/formatters';
import type { ReactNode } from 'react';

const percent = numberFormatter({ style: 'percent', maximumFractionDigits: 1 });

function Sparkline({ points }: { points: number[] }) {
  if (points.length < 2) return null;
  const min = Math.min(...points);
  const span = Math.max(...points) - min || 1;
  const width = 96;
  const height = 28;
  const path = points
    .map((value, index) => {
      const x = (index / (points.length - 1)) * width;
      const y = height - 3 - ((value - min) / span) * (height - 6);
      return `${index === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(' ');
  return (
    <svg
      className="adm-kpi-spark"
      viewBox={`0 0 ${width} ${height}`}
      width={width}
      height={height}
      aria-hidden="true"
      focusable="false"
    >
      <path d={path} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

/**
 * One headline number. `change` is the fractional change against the previous period (0.12 is +12%);
 * null means there is nothing to compare with. `lowerIsBetter` flips the colour for measures like refunds.
 */
export function KpiTile({
  label,
  value,
  change,
  lowerIsBetter,
  sparkline,
  footnote,
  emphasis,
}: {
  label: string;
  value: ReactNode;
  change?: number | null;
  lowerIsBetter?: boolean;
  sparkline?: number[];
  footnote?: string;
  /** Highlights the headline figure of a group. */
  emphasis?: boolean;
}) {
  const { t } = useTranslation('admin-ui');
  let delta: ReactNode = null;
  if (change !== undefined) {
    if (change === null || !Number.isFinite(change)) {
      delta = <span className="adm-kpi-change">{t('admin-ui:kpi_noPrevious')}</span>;
    } else {
      const rounded = Math.round(Math.abs(change) * 1000) / 1000;
      const direction = rounded === 0 ? 'flat' : change > 0 ? 'up' : 'down';
      const good =
        direction === 'flat' ? 'flat' : (direction === 'up') !== !!lowerIsBetter ? 'good' : 'bad';
      const text = percent.format(rounded);
      const Icon =
        direction === 'up' ? ArrowUpRight : direction === 'down' ? ArrowDownRight : Minus;
      delta = (
        <span className="adm-kpi-change" data-direction={direction} data-outcome={good}>
          <Icon size={15} aria-hidden="true" />
          <span aria-hidden="true">{direction === 'flat' ? '0%' : text}</span>
          <span className="sr-only">
            {direction === 'flat'
              ? t('admin-ui:kpi_flat')
              : t(direction === 'up' ? 'kpi_up' : 'kpi_down', { value: text })}
          </span>
        </span>
      );
    }
  }
  return (
    <div className="adm-kpi" data-emphasis={emphasis ? '' : undefined}>
      <span className="adm-kpi-label">{label}</span>
      <strong className="adm-kpi-value">{value}</strong>
      {delta || (sparkline && sparkline.length > 1) ? (
        <div className="adm-kpi-foot">
          {delta}
          {sparkline ? <Sparkline points={sparkline} /> : null}
        </div>
      ) : null}
      {footnote ? <small className="adm-kpi-note">{footnote}</small> : null}
    </div>
  );
}
