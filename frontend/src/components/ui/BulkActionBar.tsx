import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from './Button';

/**
 * The bar that appears under a selectable DataTable while rows are selected: how many, the actions
 * that apply to them, and a way to clear the selection. Renders nothing when count is 0.
 */
export function BulkActionBar({
  count,
  onClear,
  children,
}: {
  count: number;
  onClear: () => void;
  /** Bulk actions, as Button elements. */
  children?: ReactNode;
}) {
  const { t } = useTranslation('ui');
  if (count <= 0) return null;
  return (
    <div className="tb-bulk-bar" role="region" aria-label={t('ui:bulk_label')}>
      <p className="tb-bulk-count" role="status">
        {t('ui:bulk_selected', { count })}
      </p>
      <div className="tb-bulk-actions">
        {children}
        <Button variant="ghost" onClick={onClear}>
          {t('ui:bulk_clear')}
        </Button>
      </div>
    </div>
  );
}
