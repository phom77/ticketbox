import type { ReactNode } from 'react';
import './blocks.css';

/** The card that holds a sign-in, registration or recovery form: one heading, optional text, then the form. */
export function AuthCard({
  title,
  description,
  titleId = 'auth-title',
  children,
}: {
  title: string;
  description?: ReactNode;
  titleId?: string;
  children: ReactNode;
}) {
  return (
    <section className="aud-auth-card" aria-labelledby={titleId}>
      <header className="aud-auth-heading">
        <h1 id={titleId}>{title}</h1>
        {description}
      </header>
      {children}
    </section>
  );
}
