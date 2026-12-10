import { AlertTriangle, CheckCircle2, Inbox, Info, XCircle } from 'lucide-react';
import type { ReactNode } from 'react';
import type { BadgeTone } from './statusTones';
import './blocks.css';

const icons: Record<BadgeTone, typeof Info> = {
  success: CheckCircle2,
  warning: AlertTriangle,
  danger: XCircle,
  info: Info,
  neutral: Inbox,
};

/**
 * The outcome of a buyer step: payment result, confirmation, not found or an empty list. A tone and
 * icon, the heading, a short body, key facts and the next actions. Danger results are announced as alerts.
 */
export function ResultPanel({
  tone = 'neutral',
  icon,
  title,
  headingLevel = 1,
  children,
  facts,
  actions,
  className,
}: {
  tone?: BadgeTone;
  /** Replaces the tone's default icon. */
  icon?: ReactNode;
  title: ReactNode;
  headingLevel?: 1 | 2 | 3;
  children?: ReactNode;
  /** Short label and value pairs, for example the order reference or the amount paid. */
  facts?: Array<{ label: ReactNode; value: ReactNode }>;
  actions?: ReactNode;
  className?: string;
}) {
  const Heading = `h${headingLevel}` as 'h1' | 'h2' | 'h3';
  const Icon = icons[tone];
  return (
    <section
      className={['aud-result', className].filter(Boolean).join(' ')}
      data-tone={tone}
      role={tone === 'danger' ? 'alert' : undefined}
    >
      <span className="aud-result-icon" aria-hidden="true">
        {icon ?? <Icon />}
      </span>
      <Heading className="aud-result-title">{title}</Heading>
      {children ? (
        typeof children === 'string' ? (
          <p className="aud-result-body">{children}</p>
        ) : (
          <div className="aud-result-body">{children}</div>
        )
      ) : null}
      {facts?.length ? (
        <dl className="aud-result-facts">
          {facts.map((fact, index) => (
            <div key={index}>
              <dt>{fact.label}</dt>
              <dd>{fact.value}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      {actions ? <div className="aud-result-actions">{actions}</div> : null}
    </section>
  );
}
