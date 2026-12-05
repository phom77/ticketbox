import { Lock } from 'lucide-react';
import { useId, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Badge } from './Badge';
import type { BadgeTone } from './statusTones';

/**
 * A locked, empty or no-access screen that explains what is missing and what to do next: an icon, a
 * title, a description, the permission that is needed (when there is one), who can grant it, and actions.
 */
export function AccessState({
  icon,
  tone = 'neutral',
  title,
  description,
  needs,
  hint,
  actions,
  children,
  role,
  headingLevel = 2,
}: {
  icon?: ReactNode;
  tone?: BadgeTone;
  title: ReactNode;
  description?: ReactNode;
  /** Names of the permissions that unlock the screen; any one is enough. Shown as "Needs: ...". */
  needs?: string[];
  /** Who can grant the access, for example "Ask a member who manages members in Acme". */
  hint?: ReactNode;
  actions?: ReactNode;
  /** Extra content between the explanation and the actions, such as a list of next steps. */
  children?: ReactNode;
  /** 'alert' when a failure caused the state. */
  role?: 'status' | 'alert';
  headingLevel?: 1 | 2;
}) {
  const { t } = useTranslation('ui');
  const titleId = useId();
  const Heading = headingLevel === 1 ? 'h1' : 'h2';
  const grants = needs?.join(t('ui:access_or')) ?? '';
  return (
    <section className="tb-access" data-tone={tone} aria-labelledby={titleId} role={role}>
      <span className="tb-access-icon" aria-hidden="true">
        {icon ?? <Lock size={22} />}
      </span>
      <Heading className="tb-access-title" id={titleId}>
        {title}
      </Heading>
      {description ? <p className="tb-access-description">{description}</p> : null}
      {grants ? (
        <p className="tb-access-needs">
          <Badge tone="warning">{t('ui:access_needs', { grants })}</Badge>
        </p>
      ) : null}
      {hint ? <p className="tb-access-hint">{hint}</p> : null}
      {children ? <div className="tb-access-body">{children}</div> : null}
      {actions ? <div className="tb-access-actions">{actions}</div> : null}
    </section>
  );
}
