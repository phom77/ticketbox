import { useEffect, useRef, type ReactNode } from 'react';
import { useDocumentTheme } from '../../hooks/useThemePreference';
import { AuthCard } from '../ui/AuthCard';
import { LanguageSelect } from '../LanguageSelect';
import { Logo, ThemeToggle } from './PublicLayout';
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
  useDocumentTheme();
  return (
    <div className="buyer-auth">
      <header className="buyer-auth-top">
        <div className="page-width">
          <Logo />
          <div className="buyer-auth-top-actions">
            <LanguageSelect />
            <ThemeToggle />
          </div>
        </div>
      </header>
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
