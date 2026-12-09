import type { ReactNode } from 'react';

/** The black rule above an uppercase tracked heading, with an optional "See all" action on the right. */
export function SectionHeading({
  title,
  headingLevel = 2,
  action,
  id,
}: {
  title: ReactNode;
  headingLevel?: 1 | 2 | 3;
  action?: ReactNode;
  id?: string;
}) {
  const Heading = `h${headingLevel}` as 'h1' | 'h2' | 'h3';
  return (
    <div className="aud-section-heading">
      <div>
        <span className="aud-rule" aria-hidden="true" />
        <Heading id={id}>{title}</Heading>
      </div>
      {action ? <div className="aud-section-heading-action">{action}</div> : null}
    </div>
  );
}
