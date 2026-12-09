import type { ElementType, ReactNode } from 'react';

/** The white bordered surface (4px corners, hairline) the checkout and account sections sit on. */
export function Card({
  title,
  description,
  action,
  inset = false,
  padding = 'md',
  headingLevel = 2,
  as: Tag = 'section',
  className,
  children,
  ...rest
}: {
  title?: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  inset?: boolean;
  padding?: 'md' | 'none';
  headingLevel?: 2 | 3;
  as?: ElementType;
  id?: string;
  /** -1 lets a link or script move focus to the card, for in-page "jump to" actions. */
  tabIndex?: number;
  className?: string;
  children?: ReactNode;
  'aria-label'?: string;
  'aria-labelledby'?: string;
}) {
  const Heading = headingLevel === 2 ? 'h2' : 'h3';
  return (
    <Tag
      {...rest}
      className={['aud-card', inset ? 'aud-card-inset' : '', className].filter(Boolean).join(' ')}
      data-padding={padding}
    >
      {title || action ? (
        <header className="aud-card-header">
          <div>
            {title ? <Heading className="aud-card-title">{title}</Heading> : null}
            {description ? <p className="aud-card-description">{description}</p> : null}
          </div>
          {action ? <div className="aud-card-action">{action}</div> : null}
        </header>
      ) : null}
      {children}
    </Tag>
  );
}
