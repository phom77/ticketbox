import './admin-ui.css';
import { useId, type ReactNode } from 'react';

/** A card with a consistent heading row; the heading names the region for assistive technology. */
export function AdminSection({
  title,
  description,
  actions,
  children,
  className,
}: {
  title?: string;
  description?: string;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  const headingId = useId();
  return (
    <section
      className={`adm-section${className ? ` ${className}` : ''}`}
      aria-labelledby={title ? headingId : undefined}
    >
      {title || actions ? (
        <header className="adm-section-header">
          <div className="adm-section-copy">
            {title ? <h2 id={headingId}>{title}</h2> : null}
            {description ? <p>{description}</p> : null}
          </div>
          {actions ? <div className="adm-section-actions">{actions}</div> : null}
        </header>
      ) : null}
      <div className="adm-section-body">{children}</div>
    </section>
  );
}
