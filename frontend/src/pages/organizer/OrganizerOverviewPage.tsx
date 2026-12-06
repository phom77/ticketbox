import { Plus } from 'lucide-react';
import { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getSalesSummary } from '../../api/sales';
import { ButtonLink, Card, Page, PageHeader, SegmentedControl } from '../../components/ui';
import {
  GrantAccessState,
  useOrganization,
} from '../../features/organizations/OrganizationProvider';
import { dashboardTime } from '../../features/operations-dashboard/dashboardContext';
import { presetRange } from '../../features/reporting/salesPeriod';
import { useDisplayMoney } from '../../features/reporting/useDisplayMoney';
import { dashboardPeriods, type DashboardPeriod } from '../../features/workspace/dashboardPeriod';
import { OrganizerKpis } from './dashboard/OrganizerKpis';
import { OrganizerNeedsAttention } from './dashboard/OrganizerNeedsAttention';
import { OrganizerNextSevenDays, OrganizerOnSale } from './dashboard/OrganizerOnSale';
import { OrganizerSalesTrend } from './dashboard/OrganizerSalesTrend';
import { OrganizerSetupChecklist } from './dashboard/OrganizerSetupChecklist';
import { useSection } from './dashboard/useSection';
import './dashboard/organizerDashboard.css';

type Grants = { events: boolean; finance: boolean; members: boolean };

function OrganizerDashboard({ id, name, grants }: { id: string; name: string; grants: Grants }) {
  const { t } = useTranslation('operations-dashboard');
  const [asOf] = useState(() => new Date());
  const [period, setPeriod] = useState<DashboardPeriod>('last7');
  const range = useMemo(() => presetRange(period), [period]);
  const display = useDisplayMoney();
  const sales = grants.events || grants.finance;
  const loadSummary = useCallback(
    (signal: AbortSignal) => getSalesSummary(range, signal, { compare: 'previous' }),
    [range],
  );
  const [summary, retrySummary] = useSection(sales ? loadSummary : null);

  return (
    <Page>
      <PageHeader
        title={name}
        description={t('operations-dashboard:asOf', { time: dashboardTime.format(asOf) })}
        actions={
          <>
            {sales && (
              <SegmentedControl
                label={t('admin-events:dashboard_period')}
                value={period}
                onChange={setPeriod}
                options={dashboardPeriods.map((value) => ({
                  value,
                  label: t(`admin-events:period_${value}`),
                }))}
              />
            )}
            {grants.events && (
              <ButtonLink
                variant="primary"
                to="/organizer/events/new"
                icon={<Plus size={17} aria-hidden="true" />}
              >
                {t('operations-dashboard:createConcert')}
              </ButtonLink>
            )}
          </>
        }
      />
      {!grants.events && (
        <GrantAccessState
          grants={['EVENTS']}
          title={t('performances:organizationEventAccessRequired')}
          description={t('operations-dashboard:eventsGrantRequired')}
          backTo={null}
        />
      )}
      <div className="org-dash">
        {sales && (
          <OrganizerKpis
            result={summary}
            retry={retrySummary}
            finance={grants.finance}
            display={display}
          />
        )}
        <div className="org-dash-grid">
          <div className="org-dash-main">
            {sales && (
              <OrganizerSalesTrend
                period={period}
                range={range}
                finance={grants.finance}
                display={display}
              />
            )}
            {sales && <OrganizerOnSale />}
          </div>
          <div className="org-dash-side">
            <OrganizerSetupChecklist
              organizationId={id}
              events={grants.events}
              members={grants.members}
            />
            {(grants.events || grants.finance) && (
              <OrganizerNeedsAttention events={grants.events} finance={grants.finance} />
            )}
          </div>
        </div>
        {sales && <OrganizerNextSevenDays events={grants.events} />}
        {(grants.finance || grants.members) && (
          <Card title={t('operations-dashboard:organizationTools')}>
            <div className="org-dash-tools">
              {grants.finance && (
                <>
                  <ButtonLink to="/organizer/reports?view=reconciliation">
                    {t('operations-dashboard:financialReports')}
                  </ButtonLink>
                  <ButtonLink to="/organizer/orders">
                    {t('shared:operationsLayout_donHangVe')}
                  </ButtonLink>
                </>
              )}
              {grants.members && (
                <ButtonLink to="/organizer/members">
                  {t('organizer:organizerOverviewPage_thanhVien')}
                </ButtonLink>
              )}
            </div>
          </Card>
        )}
      </div>
    </Page>
  );
}

export function OrganizerOverviewPage() {
  const { t } = useTranslation();
  const selected = useOrganization()?.selected;
  if (!selected)
    return (
      <Page>
        <PageHeader title={t('organizer:organizerOverviewPage_toChucCuaBan')} />
      </Page>
    );
  return (
    <OrganizerDashboard
      key={selected.id}
      id={selected.id}
      name={selected.name}
      grants={{
        events: selected.grants.includes('EVENTS'),
        finance: selected.grants.includes('FINANCE'),
        members: selected.grants.includes('MEMBERS'),
      }}
    />
  );
}
