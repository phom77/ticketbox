import { useTranslation } from 'react-i18next';
import { translate } from '../../../i18n';

type BadgeVariant = 'success' | 'warning' | 'error' | 'info' | 'muted';

export function StatusBadge({ label, variant }: { label: string; variant: BadgeVariant }) {
  useTranslation();
  return (
    <span className={`status-badge badge-${variant}`}>
      {translate(`status_${label}`, { defaultValue: label })}
    </span>
  );
}
