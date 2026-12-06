import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Callout } from '../../components/ui/index';

/** Loading and error states of one section of an order page; renders the section when it is ready. */
export function SectionState({
  state,
  onRetry,
  children,
}: {
  state: { status: 'loading' | 'error' | 'ready' };
  onRetry: () => void;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  if (state.status === 'loading')
    return (
      <p className="admin-order-note" role="status">
        {t('admin-orders:sectionLoading')}
      </p>
    );
  if (state.status === 'error')
    return (
      <Callout
        tone="danger"
        role="alert"
        title={t('admin-orders:sectionFailed')}
        actions={
          <Button size="sm" onClick={onRetry}>
            {t('admin-orders:retry')}
          </Button>
        }
      />
    );
  return <>{children}</>;
}
