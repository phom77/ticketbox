import { useState } from 'react';
import { Plus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ButtonLink, Page, PageHeader, SegmentedControl } from '../../components/ui';
import { AdminPaymentHealth } from './dashboard/AdminPaymentHealth';
import { AdminPlatformPulse, AdminStartingSoon } from './dashboard/AdminPlatformPulse';
import { AdminConversion, AdminSalesMix } from './dashboard/AdminSalesMix';
import { AdminSalesOverview } from './dashboard/AdminSalesOverview';
import { AdminSellThrough } from './dashboard/AdminSellThrough';
import { dashboardPeriods, type DashboardPeriod } from './dashboard/dashboardPeriod';
import { NeedsActionBoard } from './NeedsActionBoard';
import './adminDashboardEvents.css';

/**
 * The platform dashboard: what needs a decision, what is happening now, and how the chosen period sold.
 * Live figures (needs action, right now, starting soon, sell-through) ignore the period switch.
 */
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
      <div className="adm-dashboard">
        <div className="adm-dashboard-now">
          <NeedsActionBoard />
          <AdminPlatformPulse />
        </div>
        <AdminSalesOverview period={period} />
        <AdminConversion period={period} />
        <div className="adm-grid-3">
          <AdminStartingSoon />
          <AdminSalesMix period={period} />
        </div>
        <div className="adm-dashboard-split">
          <AdminSellThrough />
          <AdminPaymentHealth period={period} />
        </div>
      </div>
    </Page>
  );
}
