import './admin-ui.css';
import type { ReactNode } from 'react';
import type { BadgeTone } from './statusTones';

export type TimelineItem = {
  id: string;
  title: ReactNode;
  description?: ReactNode;
  /** Already formatted, for example with formatAdminDateTime. */
  time?: string;
  /** ISO value for the machine-readable time attribute. */
  dateTime?: string;
  tone?: BadgeTone;
};

/** A vertical, newest-first or oldest-first list of events; the caller decides the order. */
export function Timeline({ items, label }: { items: TimelineItem[]; label?: string }) {
  return (
    <ol className="adm-timeline" aria-label={label}>
      {items.map((item) => (
        <li key={item.id} className="adm-timeline-item" data-tone={item.tone ?? 'neutral'}>
          <span className="adm-timeline-dot" aria-hidden="true" />
          <div className="adm-timeline-copy">
            <strong>{item.title}</strong>
            {item.description ? <p>{item.description}</p> : null}
            {item.time ? <time dateTime={item.dateTime}>{item.time}</time> : null}
          </div>
        </li>
      ))}
    </ol>
  );
}
