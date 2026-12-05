import type { ReactNode } from 'react';
import { Inbox } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button, Card, EmptyState } from '../../../components/ui';
import type { Resource } from '../../../features/workspace/useAdminResource';
import '../adminReview.css';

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
      <div className="tb-table-state" role="status">
        <span className="sr-only">{t('admin-events:state_loading')}</span>
        <div aria-hidden="true" className="tb-skeleton-rows">
          {Array.from({ length: 3 }, (_, index) => (
            <span key={index} className="tb-skeleton" />
          ))}
        </div>
      </div>
    );
  if (resource.status === 'error')
    return (
      <Card>
        <div role="alert">
          <EmptyState
            title={t('admin-events:state_error')}
            action={
              <Button size="sm" onClick={retry}>
                {t('admin-events:state_retry')}
              </Button>
            }
          />
        </div>
      </Card>
    );
  if (count(resource.data) === 0)
    return (
      <Card>
        <EmptyState icon={<Inbox size={22} />} title={empty} />
      </Card>
    );
  return <>{children(resource.data)}</>;
}

/** Loading and error line for the detail of one queued item, shown inside its card. */
export function DetailState({
  status,
  error,
  retry,
}: {
  status: 'loading' | 'error' | 'ready';
  error: string;
  retry: () => void;
}) {
  const { t } = useTranslation('admin-events');
  if (status === 'loading')
    return (
      <p className="rv-muted" role="status">
        {t('admin-events:state_loading')}
      </p>
    );
  if (status === 'error')
    return (
      <div className="rv-inline-error">
        <p role="alert">{error}</p>
        <Button size="sm" onClick={retry}>
          {t('admin-events:state_retry')}
        </Button>
      </div>
    );
  return null;
}
