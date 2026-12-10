import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router-dom';
import { ButtonLink } from '../../components/audience';
import { useAuth } from '../../features/auth/AuthContext';
import { getRoleHome, getRoleHomeLabel } from '../../features/auth/roleRoutes';
import './audience-discover.css';

/** Shown for any URL that matches no route, keeping the address so it can be reported or fixed. */
export function NotFoundPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { pathname } = useLocation();
  const heading = useRef<HTMLHeadingElement>(null);
  const canBrowse = !user || user.role === 'AUDIENCE' || user.role === 'ORGANIZER';
  const home = getRoleHome(user?.role);

  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
  }, []);

  return (
    <section className="dc-page" aria-labelledby="not-found-title">
      <div className="dc-notfound">
        <p className="dc-notfound-code" aria-hidden="true">
          {t('shared:notFound_code')}
        </p>
        <h1 id="not-found-title" ref={heading} tabIndex={-1}>
          {t('shared:notFound_title')}
        </h1>
        <p className="dc-muted">{t('shared:notFound_body')}</p>
        <p className="dc-notfound-path">{t('shared:notFound_path', { path: pathname })}</p>
        <div className="dc-notfound-actions">
          <ButtonLink variant="primary" to={home}>
            {getRoleHomeLabel(user?.role)}
          </ButtonLink>
          {canBrowse && home !== '/events' ? (
            <ButtonLink to="/events">{t('shared:notFound_browse')}</ButtonLink>
          ) : null}
        </div>
      </div>
    </section>
  );
}
