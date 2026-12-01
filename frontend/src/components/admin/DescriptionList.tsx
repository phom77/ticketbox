import './admin-ui.css';
import type { ReactNode } from 'react';

export type DescriptionItem = {
  label: string;
  value: ReactNode;
  hidden?: boolean;
  /** Spans the whole row, for long text such as a description. */
  wide?: boolean;
};

/** Labeled key/value facts in a responsive grid. An empty value shows a dash. */
export function DescriptionList({ items }: { items: DescriptionItem[] }) {
  return (
    <dl className="adm-description-list">
      {items
        .filter((item) => !item.hidden)
        .map((item) => (
          <div
            key={item.label}
            className="adm-description-item"
            data-wide={item.wide ? '' : undefined}
          >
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
