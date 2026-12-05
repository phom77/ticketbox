import { ArrowLeft } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

/** Page content width: full (directories, dashboards) or narrow and centred (forms, queues, settings). */
export function Page({
  width = 'full',
  children,
}: {
  width?: 'full' | 'narrow';
  children: ReactNode;
}) {
  return (
    <div className="tb-page" data-width={width}>
      {children}
    </div>
  );
}

/**
 * Title, one-line description and the page's actions. The entity variant (a record such as an event
 * or order) sits in a card with media, badges and meta text.
 */
export function PageHeader({
  title,
  description,
  actions,
  back,
  media,
  badges,
  meta,
  variant = 'page',
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  back?: { to: string; label: string };
  media?: ReactNode;
  badges?: ReactNode;
  meta?: ReactNode;
  variant?: 'page' | 'entity';
}) {
  return (
    <div className="tb-page-header-block">
      {back ? (
        <Link className="tb-back-link" to={back.to}>
          <ArrowLeft size={16} aria-hidden="true" />
          {back.label}
        </Link>
      ) : null}
      <header className="tb-page-header" data-variant={variant}>
        {media ? <div className="tb-page-header-media">{media}</div> : null}
        <div className="tb-page-header-copy">
          <div className="tb-page-header-title">
            <h1>{title}</h1>
            {badges ? <div className="tb-page-header-badges">{badges}</div> : null}
          </div>
          {description ? <p>{description}</p> : null}
          {meta ? <p className="tb-page-header-meta">{meta}</p> : null}
        </div>
        {actions ? <div className="tb-page-header-actions">{actions}</div> : null}
      </header>
    </div>
  );
}
