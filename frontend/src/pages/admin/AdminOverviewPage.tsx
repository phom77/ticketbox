import { useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { AdminPageHeader } from '../../components/admin/AdminPageHeader';
import { AdminPaymentHealth } from './dashboard/AdminPaymentHealth';
import { AdminSalesOverview } from './dashboard/AdminSalesOverview';
import { AdminSellThrough } from './dashboard/AdminSellThrough';
import { dashboardPeriods, type DashboardPeriod } from './dashboard/dashboardPeriod';
import { NeedsActionBoard } from './NeedsActionBoard';
import './adminEvents.css';

export function AdminOverviewPage() {
  const { t } = useTranslation('admin-events');
  const [period, setPeriod] = useState<DashboardPeriod>('last7');

  return (
    <>
      <AdminPageHeader
        title={t('admin-events:dashboard_title')}
        description={t('admin-events:dashboard_description')}
        actions={
          <>
            <div
              className="ops-segmented"
              role="group"
              aria-label={t('admin-events:dashboard_period')}
            >
              {dashboardPeriods.map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={period === value}
                  onClick={() => setPeriod(value)}
                >
                  {t(`period_${value}`)}
                </button>
              ))}
            </div>
            <Link className="admin-primary-action" to="/admin/events/new">
              {t('admin-events:createEvent')}
              <ArrowUpRight aria-hidden="true" size={17} />
            </Link>
          </>
        }
      />
      <NeedsActionBoard />
      <AdminSalesOverview period={period} />
      <AdminSellThrough />
      <AdminPaymentHealth period={period} />
    </>
  );
}
