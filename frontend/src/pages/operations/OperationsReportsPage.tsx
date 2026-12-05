import { useLayoutEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import type { ManagementApiScope } from '../../api/admin';
import { ButtonLink, Page, PageHeader, Tabs } from '../../components/ui';
import {
  GrantAccessState,
  useOrganization,
} from '../../features/organizations/OrganizationProvider';
import { SalesReport } from '../../features/reporting/SalesReport';
import { StatementsView } from '../../features/reporting/StatementsView';
import { ReconciliationPage } from '../../features/reporting/ReconciliationPage';
import { OperationalReport } from './OperationalReport';
import '../../features/reporting/reports.css';

type ReportView = 'operations' | 'reconciliation' | 'sales' | 'statements';
const TAB_PREFIX = 'organizer-reports';

function reportView(param: string | null, defaultView: ReportView): ReportView {
  // The completed-concert revenue view was replaced by live sales.
  if (param === 'revenue') return 'sales';
  if (
    param === 'operations' ||
    param === 'reconciliation' ||
    param === 'sales' ||
    param === 'statements'
  )
    return param;
  return defaultView;
}

function safeReturn(target: string | null, scope: ManagementApiScope) {
  if (!target || !target.startsWith(`/${scope}/`)) return undefined;
  const url = new URL(target, window.location.origin);
  if (url.origin !== window.location.origin) return undefined;
  const path = url.pathname.split('/').filter(Boolean);
  if (
    path[0] !== scope ||
    !['events', 'concerts', 'performance-operations', 'event-review'].includes(path[1])
  )
    return undefined;
  return `${url.pathname}${url.search}${url.hash}`;
}

/** The organizer's reports. Platform admins use pages/admin/reports/AdminReportsPage. */
export function OperationsReportsPage({ scope }: { scope: 'organizer' }) {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const organization = useOrganization();
  const organizationId = organization?.selected?.id;
  const grants = organization?.selected?.grants;
  const operations = !!grants?.includes('EVENTS');
  const finance = !!grants?.includes('FINANCE');
  const sales = operations || finance;
  // Links from an event or performance carry its ids without a view; they belong to the operations report.
  const scoped = ['eventId', 'performanceId', 'concertId'].some((key) => params.has(key));
  const view = reportView(
    params.get('view'),
    operations && scoped
      ? 'operations'
      : sales
        ? 'sales'
        : !operations && finance
          ? 'reconciliation'
          : 'operations',
  );
  const allowed = view === 'operations' ? operations : view === 'sales' ? sales : finance;
  const previous = useRef(organizationId);
  const switchingOrganization = previous.current !== organizationId;
  const resetFilters = switchingOrganization && params.size > (params.has('view') ? 1 : 0);

  useLayoutEffect(() => {
    if (!switchingOrganization) return;
    previous.current = organizationId;
    if (!resetFilters) return;
    setParams(params.has('view') ? { view } : {}, { replace: true });
  }, [organizationId, params, resetFilters, setParams, switchingOrganization, view]);

  const returnTo = allowed && !resetFilters ? safeReturn(params.get('returnTo'), scope) : undefined;
  const concertId = allowed && !resetFilters ? params.get('concertId') : null;

  function select(target: ReportView) {
    if (target === view) return;
    const next = new URLSearchParams({ view: target });
    // Reconciliation opened from an operations report keeps the concert and the way back.
    if (target === 'reconciliation' && view === 'operations' && concertId) {
      next.set('concertId', concertId);
      if (returnTo) next.set('returnTo', returnTo);
    }
    setParams(next);
  }

  const tabs = [
    ...(sales ? [{ value: 'sales' as const, label: t('operations-reports:sales') }] : []),
    ...(operations
      ? [{ value: 'operations' as const, label: t('operations-reports:operations') }]
      : []),
    ...(finance
      ? [
          { value: 'reconciliation' as const, label: t('operations-reports:reconciliation') },
          { value: 'statements' as const, label: t('operations-reports:statements') },
        ]
      : []),
  ];

  return (
    <Page>
      <PageHeader
        title={t('operations-reports:title')}
        description={t('operations-reports:organizerDescription')}
        back={returnTo ? { to: returnTo, label: t('operations-reports:backToConcert') } : undefined}
        actions={
          finance ? (
            <ButtonLink to="/organizer/orders">{t('operations-reports:orders')}</ButtonLink>
          ) : undefined
        }
      />
      {tabs.length > 0 ? (
        <div className="reports-views">
          <Tabs
            label={t('operations-reports:views')}
            idPrefix={TAB_PREFIX}
            value={view}
            onChange={select}
            tabs={tabs}
          />
        </div>
      ) : null}
      <div
        role="tabpanel"
        id={`${TAB_PREFIX}-${view}`}
        aria-labelledby={`${TAB_PREFIX}-tab-${view}`}
        className="reports-panel"
      >
        {!allowed ? (
          <ReportAccessNotice
            area={view === 'operations' ? 'operations' : view === 'sales' ? 'sales' : 'finance'}
          />
        ) : resetFilters ? (
          <p role="status">{t('operations-reports:loading')}</p>
        ) : view === 'operations' ? (
          <OperationalReport key={organizationId ?? scope} scope={scope} />
        ) : view === 'statements' ? (
          <StatementsView key={organizationId} />
        ) : view === 'reconciliation' ? (
          <ReconciliationPage key={organizationId ?? scope} embedded />
        ) : (
          <SalesReport key={organizationId} finance={finance} />
        )}
      </div>
    </Page>
  );
}

function ReportAccessNotice({ area }: { area: 'operations' | 'finance' | 'sales' }) {
  const { t } = useTranslation();
  return (
    <GrantAccessState
      grants={
        area === 'operations'
          ? ['EVENTS']
          : area === 'finance'
            ? ['FINANCE']
            : ['EVENTS', 'FINANCE']
      }
      title={t('shared:accessReportTitle')}
      description={t(
        area === 'operations'
          ? 'operations-reports:operationsAccess'
          : area === 'sales'
            ? 'operations-reports:salesAccess'
            : 'operations-reports:financeAccess',
      )}
    />
  );
}
