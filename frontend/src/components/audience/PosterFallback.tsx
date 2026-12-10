import { Ticket } from 'lucide-react';
import './blocks.css';

const tints = ['violet', 'teal', 'orange', 'green', 'blue'] as const;

/** A stable number for a title, so the same event always gets the same tint. */
function posterTintIndex(title: string) {
  let hash = 0;
  for (const char of title) hash = (hash * 31 + (char.codePointAt(0) ?? 0)) >>> 0;
  return hash % tints.length;
}

function initials(title: string) {
  return title
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => Array.from(word)[0])
    .join('')
    .toUpperCase();
}

/**
 * The placeholder for an event without a poster: a token tint chosen from the title, the initials
 * and a ticket mark. Pass `label` when it is the only description of the image; leave it out when
 * the surrounding link or heading already names the event.
 */
export function PosterFallback({
  title,
  label,
  className,
}: {
  title: string;
  /** Accessible name, for example "No poster for {title}". Omit to hide the placeholder from assistive technology. */
  label?: string;
  className?: string;
}) {
  return (
    <div
      className={['aud-poster-fallback', className].filter(Boolean).join(' ')}
      data-tint={tints[posterTintIndex(title)]}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <Ticket aria-hidden="true" />
      <span aria-hidden="true">{initials(title)}</span>
    </div>
  );
}
