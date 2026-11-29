import { useTranslation } from 'react-i18next';
import { AdminPageHeader } from '../../components/admin/AdminPageHeader';
import { ExchangeRatePanel } from '../../features/reporting/ExchangeRatePanel';
import '../organizer/WorkspaceRecords.css';
import '../../features/reporting/reporting.css';

export function AdminSettingsPage() {
  const { t } = useTranslation();
  return (
    <>
      <AdminPageHeader title={t('shared:operationsSettings')} />
      <ExchangeRatePanel />
    </>
  );
}
