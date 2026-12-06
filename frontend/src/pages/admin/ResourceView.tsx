import { AlertTriangle } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, EmptyState } from '../../components/ui';
import type { Resource } from '../../features/workspace/useAdminResource';

/** Loading and error states of one piece of a workspace page, built from the design-system library. */
export function ResourceView<T>({
  resource,
  retry,
  errorText,
  children,
}: {
  resource: Resource<T>;
  retry: () => void;
  /** Overrides the generic "could not be loaded" sentence. */
  errorText?: string;
  children: (data: T) => ReactNode;
}) {
  const { t } = useTranslation('admin-events');
  if (resource.status === 'loading')
    return (
      <div role="status" className="adm-loading">
        <span className="sr-only">{t('admin-events:state_loading')}</span>
        <span className="tb-skeleton" aria-hidden="true" />
      </div>
    );
  if (resource.status === 'error')
    return (
      <div role="alert">
        <EmptyState
          icon={<AlertTriangle size={22} />}
          title={errorText ?? t('admin-events:state_error')}
          action={
            <Button size="sm" onClick={retry}>
              {t('admin-events:state_retry')}
            </Button>
          }
        />
      </div>
    );
  return <>{children(resource.data)}</>;
}
