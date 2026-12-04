import type { ReactNode } from 'react';
import type { BadgeTone } from './statusTones';

export type TimelineItem = {
  id: string;
  title: ReactNode;
  description?: ReactNode;
  /** Already formatted, for example "Dec 4, 05:14". */
  time?: string;
  /** ISO value for the machine-readable time attribute. */
  dateTime?: string;
  tone?: BadgeTone;
};

/** Events in order (the caller decides newest or oldest first), with the time in the mono face on the right. */
export function Timeline({ items, label }: { items: TimelineItem[]; label?: string }) {
  return (
    <ol className="tb-timeline" aria-label={label}>
      {items.map((item) => (
        <li key={item.id} data-tone={item.tone ?? 'neutral'}>
          <div className="tb-timeline-copy">
            <strong>{item.title}</strong>
            {item.description ? <p>{item.description}</p> : null}
          </div>
          {item.time ? <time dateTime={item.dateTime}>{item.time}</time> : null}
        </li>
      ))}
    </ol>
  );
}
