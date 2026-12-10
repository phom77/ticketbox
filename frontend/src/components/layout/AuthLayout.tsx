import { useEffect, useRef, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useAudienceSurface } from '../../hooks/useThemePreference';
import { AuthCard } from '../audience';
import { LanguageSelect } from '../LanguageSelect';
import { ThemeToggle, Wordmark } from './PublicLayout';
import './AuthLayout.css';

/**
 * Sign-in, registration and recovery: no site header. A centred split card (dark welcome panel, white form panel)
 * on a plain page; language and theme sit small in the top-right corner and the wordmark links home.
 */
export function AuthLayout({
  title,
  description,
  children,
}: {
  title: string;
  description?: ReactNode;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  useAudienceSurface();
  return (
    <div className="buyer-auth aud-shell">
      <div className="buyer-auth-tools">
        <LanguageSelect compact />
        <ThemeToggle />
      </div>
      <main className="buyer-auth-main">
        <div className="buyer-auth-split">
          <aside className="buyer-auth-aside">
            <div className="buyer-auth-welcome">
              <p className="buyer-auth-welcome-title">{t('shared:authLayout_welcome')}</p>
              <p className="buyer-auth-welcome-text">{t('shared:authLayout_pitch')}</p>
            </div>
            <Wordmark />
          </aside>
          <AuthCard title={title} description={description}>
            {children}
          </AuthCard>
        </div>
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
