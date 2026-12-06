import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import { Page, PageHeader, Tabs } from '../../../components/ui';
import { AdminEventsReport } from './AdminEventsReport';
import { AdminOperationsReport } from './AdminOperationsReport';
import { AdminReconciliationView } from './AdminReconciliationView';
import { AdminSalesReport } from './AdminSalesReport';
import { AdminReportFilters } from './adminReportFilters';
import { AdminReportActions } from './reportActions';
import { useAdminReportFilters } from './useAdminReportFilters';
import '../../../features/reporting/reports.css';

const views = ['sales', 'events', 'operations', 'reconciliation'] as const;
type ReportView = (typeof views)[number];
const TAB_PREFIX = 'admin-reports';

function reportView(param: string | null): ReportView {
  return views.find((view) => view === param) ?? 'sales';
}

/** Admin Reports: Sales, Operations and Reconciliation tabs sharing one filter bar kept in the address. */
export function AdminReportsPage() {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const filters = useAdminReportFilters();
  const view = reportView(params.get('view'));

  // Switching tabs keeps the shared filters and drops tab-specific parameters such as groupBy.
  function select(target: ReportView) {
    const next = new URLSearchParams();
    for (const name of ['from', 'to', 'organizationId', 'eventId']) {
      const value = params.get(name);
      if (value) next.set(name, value);
    }
    next.set('view', target);
    setParams(next);
  }

  return (
    <Page>
      <PageHeader
        title={t('operations-reports:title')}
        description={t('admin-platform:reports_description')}
        actions={<AdminReportActions />}
      />
      <div className="reports-tabs">
        <Tabs
          label={t('operations-reports:views')}
          idPrefix={TAB_PREFIX}
          value={view}
          onChange={select}
          tabs={views.map((value) => ({ value, label: t(`operations-reports:${value}`) }))}
        />
      </div>
      <AdminReportFilters
        values={filters.values}
        update={filters.update}
        today={filters.today}
        showScope={view !== 'events'}
      />
      <div
        role="tabpanel"
        id={`${TAB_PREFIX}-${view}`}
        aria-labelledby={`${TAB_PREFIX}-tab-${view}`}
        className="reports-panel"
      >
        {view === 'operations' ? (
          <AdminOperationsReport filters={filters.values} returnTo={`/admin/reports?${params}`} />
        ) : view === 'reconciliation' ? (
          <AdminReconciliationView filters={filters.values} />
        ) : view === 'events' ? (
          <AdminEventsReport filters={filters.values} />
        ) : (
          <AdminSalesReport filters={filters.values} />
        )}
      </div>
    </Page>
  );
}
