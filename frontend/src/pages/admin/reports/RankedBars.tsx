import type { ReactNode } from 'react';
import { MeterBar } from '../../../components/ui';
import type { BadgeTone } from '../../../components/ui/statusTones';

export type RankedItem = {
  key: string;
  label: string;
  value: number;
  /** The figure printed at the end of the row. */
  display: string;
  /** A smaller second figure under it, such as a share or an amount. */
  secondary?: ReactNode;
  /** Accessible value of the meter, for example "120 tickets, 24% of the total". */
  valueText: string;
  /** A status tone; without one the bars take the chart colours in order. */
  tone?: BadgeTone;
};

/** A ranked list of labelled bars on one scale, for shares and top-N lists. */
export function RankedBars({
  label,
  items,
  max,
}: {
  label: string;
  items: RankedItem[];
  max?: number;
}) {
  const top = max ?? Math.max(0, ...items.map((item) => item.value));
  return (
    <ul className="admin-reports-ranked" aria-label={label}>
      {items.map((item, index) => (
        <li key={item.key} data-n={item.tone ? undefined : (index % 6) + 1}>
          <div className="admin-reports-ranked-row">
            <span className="admin-reports-ranked-name">{item.label}</span>
            <span className="admin-reports-ranked-figure">
              <strong>{item.display}</strong>
              {item.secondary ? <small>{item.secondary}</small> : null}
            </span>
          </div>
          <MeterBar
            value={item.value}
            max={top}
            label={item.label}
            valueText={item.valueText}
            tone={item.tone}
          />
        </li>
      ))}
    </ul>
  );
}
