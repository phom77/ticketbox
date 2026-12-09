import { useEffect, useRef, type ReactNode } from 'react';
import { useAudienceSurface } from '../../hooks/useThemePreference';
import { AudBar, AuthCard } from '../audience';
import { LanguageSelect } from '../LanguageSelect';
import { ThemeToggle, Wordmark } from './PublicLayout';
import './AuthLayout.css';

export function AuthLayout({
  title,
  description,
  children,
}: {
  title: string;
  description?: ReactNode;
  children: ReactNode;
}) {
  useAudienceSurface();
  return (
    <div className="buyer-auth aud-shell">
      <AudBar
        brand={<Wordmark />}
        actions={
          <>
            <LanguageSelect compact />
            <ThemeToggle />
          </>
        }
      />
      <main className="buyer-auth-main">
        <AuthCard title={title} description={description}>
          {children}
        </AuthCard>
      </main>
    </div>
  );
}

export function AuthError({ message }: { message: string | null }) {
  const alert = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (message) alert.current?.focus();
  }, [message]);

  return message ? (
    <div className="buyer-auth-feedback" role="alert" tabIndex={-1} ref={alert}>
      <p>{message}</p>
    </div>
  ) : null;
}
