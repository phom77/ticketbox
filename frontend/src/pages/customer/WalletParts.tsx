import { AlertTriangle, CheckCircle2, Info, XCircle } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { PosterFallback } from '../../components/audience';
import type { BadgeTone } from '../../components/audience';
import './wallet.css';

const icons: Record<BadgeTone, typeof Info> = {
  success: CheckCircle2,
  warning: AlertTriangle,
  danger: XCircle,
  info: Info,
  neutral: Info,
};

/** An inline message with a tone, an optional title and actions. Errors are announced as alerts. */
export function Note({
  tone = 'info',
  title,
  children,
  actions,
  role,
  inline = false,
}: {
  tone?: BadgeTone;
  title?: ReactNode;
  children?: ReactNode;
  actions?: ReactNode;
  role?: 'status' | 'alert';
  /** Puts the actions beside the text on wide screens. */
  inline?: boolean;
}) {
  const Icon = icons[tone];
  return (
    <div className="wl-note" data-tone={tone} data-inline={inline ? '' : undefined} role={role}>
      <Icon size={18} aria-hidden="true" />
      <div className="wl-note-body">
        {title ? <strong>{title}</strong> : null}
        {children ? <span>{children}</span> : null}
      </div>
      {actions ? <div className="wl-note-actions">{actions}</div> : null}
    </div>
  );
}

/** A pill tag for a status (the mockups' rounded tag). Colour comes from the tone, never from the text. */
export function StatusTag({
  tone = 'neutral',
  children,
}: {
  tone?: BadgeTone;
  children: ReactNode;
}) {
  return (
    <span className="wl-tag" data-tone={tone}>
      {children}
    </span>
  );
}

/** The wallet page title: optional back link, an uppercase heading, one line of help, and the page's tabs or actions. */
export function WalletHeader({
  title,
  description,
  aside,
  back,
  badges,
  level = 1,
}: {
  title: ReactNode;
  description?: ReactNode;
  aside?: ReactNode;
  back?: { to: string; label: string };
  badges?: ReactNode;
  level?: 1 | 2;
}) {
  const Heading = level === 1 ? 'h1' : 'h2';
  return (
    <>
      {back ? (
        <Link className="aud-back-link wl-back" to={back.to}>
          <ArrowLeft size={18} aria-hidden="true" />
          {back.label}
        </Link>
      ) : null}
      <header className="wl-head" data-level={level}>
        <div className="wl-head-copy">
          <Heading>
            {title}
            {badges ? <span className="wl-head-badges">{badges}</span> : null}
          </Heading>
          {description ? <p>{description}</p> : null}
        </div>
        {aside ? <div className="wl-head-aside">{aside}</div> : null}
      </header>
    </>
  );
}

/** An event poster that falls back to the placeholder when there is no image or it fails. 'wide' is the mockups' 16:9 frame. */
export function Poster({
  src,
  title,
  wide = false,
}: {
  src?: string | null;
  title: string;
  wide?: boolean;
}) {
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  return (
    <div className="wl-poster" data-wide={wide ? '' : undefined}>
      <PosterFallback title={title} />
      {src && state !== 'failed' ? (
        <img
          key={src}
          src={src}
          alt=""
          loading="lazy"
          data-ready={state === 'ready' ? '' : undefined}
          onLoad={() => setState('ready')}
          onError={() => setState('failed')}
        />
      ) : null}
    </div>
  );
}
