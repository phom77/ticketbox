import { useState } from 'react';
import { Plus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ButtonLink, Page, PageHeader, SegmentedControl } from '../../components/ui';
import { AdminKpis } from './dashboard/AdminKpis';
import { AdminLifecycle } from './dashboard/AdminLifecycle';
import { AdminPaymentHealth } from './dashboard/AdminPaymentHealth';
import { AdminSalesChart } from './dashboard/AdminSalesChart';
import { AdminStartingSoon } from './dashboard/AdminStartingSoon';
import { dashboardPeriods, type DashboardPeriod } from '../../features/workspace/dashboardPeriod';
import { useDashboardData } from './dashboard/useDashboardData';
import { NeedsActionBoard } from './NeedsActionBoard';
import '../../features/workspace/adminDashboardEvents.css';

/**
 * The platform dashboard, laid out to fit one desktop screen: headline numbers, the work waiting for an admin,
 * how the period sold, and the state of events, upcoming shows and payments. Detail lives in Reports.
 * Needs action, events by status, starting soon and the catalog figures ignore the period switch.
 */
export function AdminOverviewPage() {
  const { t } = useTranslation('admin-events');
  const [period, setPeriod] = useState<DashboardPeriod>('last7');
  const data = useDashboardData(period);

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
        <AdminKpis summary={data.summary} catalog={data.catalog} payments={data.payments} />
        <div className="adm-bento">
          <div className="adm-bento-needs">
            <NeedsActionBoard />
          </div>
          <div className="adm-bento-chart">
            <AdminSalesChart period={period} range={data.range} />
          </div>
          <AdminLifecycle slot={data.catalog} />
          <AdminStartingSoon />
          <AdminPaymentHealth slot={data.payments} />
        </div>
      </div>
    </Page>
  );
}
