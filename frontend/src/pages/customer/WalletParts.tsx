import { AlertTriangle, CheckCircle2, Info, XCircle } from 'lucide-react';
import { useState, type ReactNode } from 'react';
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

/** A square event poster that falls back to the tinted placeholder when there is no image or it fails. */
export function Poster({ src, title }: { src?: string | null; title: string }) {
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  return (
    <div className="wl-poster">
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
