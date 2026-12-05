import type { ElementType, ReactNode } from 'react';

/**
 * The white surface every section sits on (16px radius, hairline, card shadow). `inset` gives the
 * tinted sub-card used inside a card. Title and action share the header row.
 */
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
  /** 'none' lets a table run edge to edge under the header. */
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
      className={['tb-card', inset ? 'tb-card-inset' : '', className].filter(Boolean).join(' ')}
      data-padding={padding}
    >
      {title || action ? (
        <header className="tb-card-header">
          <div>
            {title ? <Heading className="tb-card-title">{title}</Heading> : null}
            {description ? <p className="tb-card-description">{description}</p> : null}
          </div>
          {action ? <div className="tb-card-action">{action}</div> : null}
        </header>
      ) : null}
      {children}
    </Tag>
  );
}
