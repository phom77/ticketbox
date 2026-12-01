import './admin-ui.css';
import { useTranslation } from 'react-i18next';
import { statusTones, type BadgeTone, type LifecycleStatus, type SalesStatus } from './statusTones';

/** A text label on a tinted pill. The label always carries the meaning; colour only reinforces it. */
export function StatusBadge({ tone, children }: { tone: BadgeTone; children: string }) {
  return <span className={`adm-badge adm-badge-${tone}`}>{children}</span>;
}

export function LifecycleBadge({ status }: { status: LifecycleStatus }) {
  const { t } = useTranslation('admin-ui');
  return <StatusBadge tone={statusTones[status]}>{t(`lifecycle_${status}`)}</StatusBadge>;
}

export function SalesBadge({ status }: { status: SalesStatus }) {
  const { t } = useTranslation('admin-ui');
  return <StatusBadge tone={statusTones[status]}>{t(`sales_${status}`)}</StatusBadge>;
}
