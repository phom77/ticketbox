import { useState } from 'react';
import { Plus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ButtonLink, Page, PageHeader, SegmentedControl } from '../../components/ui';
import { AdminPaymentHealth } from './dashboard/AdminPaymentHealth';
import { AdminSalesOverview } from './dashboard/AdminSalesOverview';
import { AdminSellThrough } from './dashboard/AdminSellThrough';
import { dashboardPeriods, type DashboardPeriod } from './dashboard/dashboardPeriod';
import { NeedsActionBoard } from './NeedsActionBoard';
import './adminDashboardEvents.css';

export function AdminOverviewPage() {
  const { t } = useTranslation('admin-events');
  const [period, setPeriod] = useState<DashboardPeriod>('last7');

  return (
    <Page>
      <PageHeader
        title={t('admin-events:dashboard_title')}
        description={t('admin-events:dashboard_description')}
        actions={
          <>
            <SegmentedControl
              label={t('admin-events:dashboard_period')}
              value={period}
              onChange={setPeriod}
              options={dashboardPeriods.map((value) => ({ value, label: t(`period_${value}`) }))}
            />
            <ButtonLink
              variant="primary"
              to="/admin/events/new"
              icon={<Plus size={17} aria-hidden="true" />}
            >
              {t('admin-events:createEvent')}
            </ButtonLink>
          </>
        }
      />
      <NeedsActionBoard />
      <AdminSalesOverview period={period} />
      <div className="adm-split">
        <AdminSellThrough />
        <AdminPaymentHealth period={period} />
      </div>
    </Page>
  );
}
