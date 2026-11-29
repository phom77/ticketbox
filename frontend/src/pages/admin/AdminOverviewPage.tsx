import { useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { AdminPageHeader } from '../../components/admin/AdminPageHeader';
import { PlatformSalesStrip } from '../../features/reporting/OverviewSales';
import { PerformanceMetrics } from '../../features/operations-dashboard/PerformanceMetrics';
import { dashboardTime } from '../../features/operations-dashboard/dashboardContext';
import { NeedsActionBoard } from './NeedsActionBoard';

export function AdminOverviewPage() {
  const { t } = useTranslation();
  const [asOf] = useState(() => new Date().toISOString());

  return (
    <>
      <AdminPageHeader
        title={t('shared:operationsLayout_tongQuan')}
        description={t('operations-dashboard:asOf', { time: dashboardTime.format(new Date(asOf)) })}
        actions={
          <Link className="admin-primary-action" to="/admin/events/new">
            {t('shared:partnerCreateAssisted')}
            <ArrowUpRight aria-hidden="true" size={17} />
          </Link>
        }
      />

      <NeedsActionBoard />

      <div className="admin-dashboard-band">
        <section className="operations-dashboard-group" aria-labelledby="admin-dashboard-live">
          <h2 id="admin-dashboard-live">{t('operations-dashboard:liveStatus')}</h2>
          <div className="operations-dashboard-grid">
            <PerformanceMetrics scope="admin" asOf={asOf} />
          </div>
        </section>
        <section className="operations-dashboard-group" aria-labelledby="admin-dashboard-sales">
          <h2 id="admin-dashboard-sales">{t('operations-dashboard:salesTitle')}</h2>
          <div className="operations-dashboard-grid">
            <PlatformSalesStrip />
          </div>
        </section>
      </div>
    </>
  );
}
