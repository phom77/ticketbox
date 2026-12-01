import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { Resource } from '../useAdminResource';

/** The shared loading, error and empty states of a review queue; a ready, non-empty list is the children. */
export function QueueState<T>({
  resource,
  retry,
  count,
  empty,
  children,
}: {
  resource: Resource<T>;
  retry: () => void;
  count: (data: T) => number;
  empty: string;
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
  if (count(resource.data) === 0)
    return (
      <section className="adm-section review-empty">
        <p>{empty}</p>
      </section>
    );
  return <>{children(resource.data)}</>;
}
