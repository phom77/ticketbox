import type { ReactNode } from 'react';
import type { BadgeTone } from './statusTones';

export type DescriptionItem = {
  label: string;
  value: ReactNode;
  hidden?: boolean;
  /** Spans the whole row, for long text such as a description. */
  wide?: boolean;
  tone?: BadgeTone;
};

/** Labelled facts in a responsive grid (small label above a bold value). An empty value shows a dash. */
export function DescriptionList({
  items,
  columns = 2,
}: {
  items: DescriptionItem[];
  columns?: 1 | 2 | 3;
}) {
  return (
    <dl className="tb-description-list" data-columns={columns}>
      {items
        .filter((item) => !item.hidden)
        .map((item) => (
          <div key={item.label} data-wide={item.wide ? '' : undefined} data-tone={item.tone}>
            <dt>{item.label}</dt>
            <dd>
              {item.value === null || item.value === undefined || item.value === ''
                ? '—'
                : item.value}
            </dd>
          </div>
        ))}
    </dl>
  );
}

/** Label/value rows with the value on the right, for payment details and summaries. */
export function KeyValueList({ items }: { items: DescriptionItem[] }) {
  return (
    <dl className="tb-key-values">
      {items
        .filter((item) => !item.hidden)
        .map((item) => (
          <div key={item.label} data-tone={item.tone}>
            <dt>{item.label}</dt>
            <dd>
              {item.value === null || item.value === undefined || item.value === ''
                ? '—'
                : item.value}
            </dd>
          </div>
        ))}
    </dl>
  );
}
