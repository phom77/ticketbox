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

/**
 * A panel that explains a consequence before the user commits (impact preview), or a notice.
 * Actions sit at the bottom right, separated by a hairline.
 */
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
    <section className="tb-callout" data-tone={tone} role={role}>
      <header>
        <span className="tb-callout-icon" aria-hidden="true">
          <Icon size={18} />
        </span>
        <div>
          <h2 className="tb-callout-title">{title}</h2>
          {description ? <p>{description}</p> : null}
        </div>
      </header>
      {children ? <div className="tb-callout-body">{children}</div> : null}
      {actions ? <footer className="tb-callout-actions">{actions}</footer> : null}
    </section>
  );
}

/** One plain line for an empty queue or list, with an optional next action. */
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
    <div className="tb-empty">
      {icon ? <span aria-hidden="true">{icon}</span> : null}
      <p className="tb-empty-title">{title}</p>
      {description ? <p>{description}</p> : null}
      {action}
    </div>
  );
}
