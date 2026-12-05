import { AlertTriangle } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, EmptyState } from '../../../components/ui';
import type { Section } from './useSection';

/** Loading, error (with a separate sentence for a missing permission) and retry for one dashboard section. */
export function SectionView<T>({
  result,
  retry,
  children,
}: {
  result: Section<T>;
  retry: () => void;
  children: (data: T) => ReactNode;
}) {
  const { t } = useTranslation('operations-dashboard');
  if (result.status === 'loading')
    return (
      <div role="status" className="org-dash-loading">
        <span className="sr-only">{t('operations-dashboard:loading')}</span>
        <span className="tb-skeleton" aria-hidden="true" />
        <span className="tb-skeleton" aria-hidden="true" />
      </div>
    );
  if (result.status === 'error')
    return (
      <div role="alert">
        <EmptyState
          icon={<AlertTriangle size={22} />}
          title={t(
            result.forbidden ? 'operations-dashboard:forbidden' : 'operations-dashboard:loadError',
          )}
          action={
            <Button size="sm" onClick={retry}>
              {t('operations-dashboard:retry')}
            </Button>
          }
        />
      </div>
    );
  return <>{children(result.data)}</>;
}
