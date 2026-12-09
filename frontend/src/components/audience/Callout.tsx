import { AlertTriangle, CheckCircle2, Info, OctagonAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import type { BadgeTone } from './statusTones';

const icons = {
  warning: AlertTriangle,
  danger: OctagonAlert,
  success: CheckCircle2,
  info: Info,
  neutral: Info,
} as const;

/** A notice or consequence preview: tonal container, icon, title, optional body and actions. */
export function Callout({
  tone = 'info',
  title,
  description,
  actions,
  children,
  role,
}: {
  tone?: BadgeTone;
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  children?: ReactNode;
  /** 'status' or 'alert' when the callout appears in response to an action. */
  role?: 'status' | 'alert';
}) {
  const Icon = icons[tone];
  return (
    <section className="aud-callout" data-tone={tone} role={role}>
      <header>
        <span className="aud-callout-icon" aria-hidden="true">
          <Icon size={20} />
        </span>
        <div>
          <h2 className="aud-callout-title">{title}</h2>
          {description ? <p>{description}</p> : null}
        </div>
      </header>
      {children ? <div className="aud-callout-body">{children}</div> : null}
      {actions ? <footer className="aud-callout-actions">{actions}</footer> : null}
    </section>
  );
}

/** The compact one-line alert (the mockups' inline error and info strips). */
export function Alert({
  tone = 'info',
  children,
  role,
}: {
  tone?: BadgeTone;
  children: ReactNode;
  role?: 'status' | 'alert';
}) {
  const Icon = icons[tone];
  return (
    <div
      className="aud-alert"
      data-tone={tone}
      role={role ?? (tone === 'danger' ? 'alert' : undefined)}
    >
      <Icon size={18} aria-hidden="true" />
      <p>{children}</p>
    </div>
  );
}

/** One plain line for an empty list, with an optional next action. */
export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="aud-empty">
      {icon ? <span aria-hidden="true">{icon}</span> : null}
      <p className="aud-empty-title">{title}</p>
      {description ? <p>{description}</p> : null}
      {action}
    </div>
  );
}
