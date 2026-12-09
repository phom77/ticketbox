import { ArrowLeft } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

/** Page content width: full, or narrow and centred (forms, account settings). */
export function Page({
  width = 'full',
  children,
}: {
  width?: 'full' | 'narrow';
  children: ReactNode;
}) {
  return (
    <div className="aud-page" data-width={width}>
      {children}
    </div>
  );
}

/** Black rule, title, one-line description and the page's actions. */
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
    <div className="aud-page-header-block">
      {back ? (
        <Link className="aud-back-link" to={back.to}>
          <ArrowLeft size={16} aria-hidden="true" />
          {back.label}
        </Link>
      ) : null}
      <header className="aud-page-header" data-variant={variant}>
        {media ? <div className="aud-page-header-media">{media}</div> : null}
        <div className="aud-page-header-copy">
          <span className="aud-rule" aria-hidden="true" />
          <div className="aud-page-header-title">
            <h1>{title}</h1>
            {badges ? <div className="aud-page-header-badges">{badges}</div> : null}
          </div>
          {description ? <p>{description}</p> : null}
          {meta ? <p className="aud-page-header-meta">{meta}</p> : null}
        </div>
        {actions ? <div className="aud-page-header-actions">{actions}</div> : null}
      </header>
    </div>
  );
}
