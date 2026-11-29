import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import { AdminPageHeader } from '../../components/admin/AdminPageHeader';
import { PlatformTabs } from './platform/PlatformTabs';
import { BusinessSettingsTab } from './settings/BusinessSettingsTab';
import { SystemStatusTab } from './settings/SystemStatusTab';

/** Settings: editable business settings, and a read-only System status in plain language. */
export function AdminSettingsPage() {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') === 'status' ? 'status' : 'business';
  return (
    <>
      <AdminPageHeader
        title={t('admin-platform:settings_title')}
        description={t('admin-platform:settings_description')}
      />
      <PlatformTabs
        label={t('admin-platform:settings_tabs')}
        value={tab}
        onChange={(next) => {
          const nextParams = new URLSearchParams(params);
          if (next === 'status') nextParams.set('tab', 'status');
          else nextParams.delete('tab');
          setParams(nextParams, { replace: true });
        }}
        tabs={[
          { id: 'business', label: t('admin-platform:tab_business') },
          { id: 'status', label: t('admin-platform:tab_status') },
        ]}
      >
        {tab === 'status' ? <SystemStatusTab /> : <BusinessSettingsTab />}
      </PlatformTabs>
    </>
  );
}
