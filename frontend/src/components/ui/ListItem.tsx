import { ChevronRight } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { RemoteImage } from '../RemoteImage';

/** An event poster or organization logo; initials when there is no image. */
export function Thumbnail({
  src,
  alt,
  fallback,
  size = 'md',
}: {
  src?: string | null;
  alt: string;
  /** Text for the placeholder tile, usually the name. */
  fallback: string;
  size?: 'sm' | 'md' | 'lg';
}) {
  if (!src) {
    return (
      <span
        className="tb-thumb tb-thumb-fallback"
        data-size={size}
        aria-hidden={alt ? undefined : true}
      >
        {fallback
          .split(/\s+/)
          .slice(0, 2)
          .map((word) => word.charAt(0))
          .join('')
          .toUpperCase()}
      </span>
    );
  }
  return <RemoteImage className="tb-thumb" data-size={size} src={src} alt={alt} loading="lazy" />;
}

/**
 * A row inside a card: an icon tile or thumbnail, a title with meta text, and a trailing value.
 * With `to`, the whole row is a link.
 */
export function ListItem({
  media,
  title,
  meta,
  trailing,
  to,
  inset = true,
}: {
  media?: ReactNode;
  title: ReactNode;
  meta?: ReactNode;
  trailing?: ReactNode;
  to?: string;
  /** Tinted sub-card background (default) or plain row with a divider. */
  inset?: boolean;
}) {
  const body = (
    <>
      {media ? <span className="tb-list-media">{media}</span> : null}
      <span className="tb-list-copy">
        <span className="tb-list-title">{title}</span>
        {meta ? <span className="tb-list-meta">{meta}</span> : null}
      </span>
      {trailing ? <span className="tb-list-trailing">{trailing}</span> : null}
      {to ? <ChevronRight className="tb-list-chevron" size={16} aria-hidden="true" /> : null}
    </>
  );
  return (
    <li className="tb-list-item" data-inset={inset ? '' : undefined}>
      {to ? (
        <Link className="tb-list-link" to={to}>
          {body}
        </Link>
      ) : (
        <div className="tb-list-link">{body}</div>
      )}
    </li>
  );
}

/** The list wrapper for ListItem rows. */
export function List({ label, children }: { label?: string; children: ReactNode }) {
  return (
    <ul className="tb-list" aria-label={label}>
      {children}
    </ul>
  );
}

/** A tinted square holding an icon, for list rows and KPI cards. */
export function IconTile({ icon, tone = 'neutral' }: { icon: ReactNode; tone?: string }) {
  return (
    <span className="tb-icon-tile" data-tone={tone} aria-hidden="true">
      {icon}
    </span>
  );
}
