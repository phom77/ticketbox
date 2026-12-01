import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { Resource } from './useAdminResource';

/** Shows the loading and error states of a resource, and its content once it is ready. */
export function AdminResourceState<T>({
  resource,
  retry,
  children,
}: {
  resource: Resource<T>;
  retry: () => void;
  children: (data: T) => ReactNode;
}) {
  const { t } = useTranslation('admin-events');
  if (resource.status === 'loading')
    return (
      <p className="adm-muted" role="status">
        {t('admin-events:state_loading')}
      </p>
    );
  if (resource.status === 'error')
    return (
      <div className="adm-inline-error">
        <p role="alert">{t('admin-events:state_error')}</p>
        <button type="button" className="admin-secondary-action ops-compact" onClick={retry}>
          {t('admin-events:state_retry')}
        </button>
      </div>
    );
  return <>{children(resource.data)}</>;
}
