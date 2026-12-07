import { Banknote, CalendarDays, CalendarClock, ShieldCheck, Ticket } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { CatalogInsights, PaymentHealth } from '../../../api/management/insights';
import type { SalesSummary } from '../../../api/sales';
import { Button, KpiCard, type CardAccent } from '../../../components/ui';
import { formatCompactMoney } from '../../../data/formatters';
import { formatPercent, integer } from '../../../features/reporting/salesFormat';
import { vndDisplay } from '../../../features/reporting/useDisplayMoney';
import type { Slot } from './useDashboardData';
import { relativeChange } from '../../../features/reporting/relativeChange';

type Figure = {
  value: ReactNode;
  change?: number | null;
  hint?: ReactNode;
  lowerIsBetter?: boolean;
};

/** One KPI that loads, fails and refreshes on its own, so a slow service never blanks the row. */
function Kpi<T>({
  slot,
  label,
  icon,
  accent,
  figure,
}: {
  slot: Slot<T>;
  label: string;
  icon: ReactNode;
  accent: CardAccent;
  figure: (data: T) => Figure;
}) {
  const { t } = useTranslation('admin-events');
  const { resource, retry } = slot;
  if (resource.status === 'loading')
    return (
      <KpiCard
        compact
        accent={accent}
        icon={icon}
        label={label}
        value={<span className="tb-skeleton adm-kpi-skeleton" aria-hidden="true" />}
        hint={<span className="sr-only">{t('admin-events:state_loading')}</span>}
      />
    );
  if (resource.status === 'error')
    return (
      <KpiCard
        compact
        accent={accent}
        icon={icon}
        label={label}
        value="—"
        hint={
          <Button
            size="sm"
            variant="ghost"
            onClick={retry}
            aria-label={`${t('admin-events:state_retry')}: ${label}`}
          >
            {t('admin-events:state_retry')}
          </Button>
        }
      />
    );
  return <KpiCard compact accent={accent} icon={icon} label={label} {...figure(resource.data)} />;
}

const paymentTotals = (health: PaymentHealth) => ({
  initiated: health.providers.reduce((sum, row) => sum + row.initiated.count, 0),
  succeeded: health.providers.reduce((sum, row) => sum + row.succeeded.count, 0),
});

/** Platform headline numbers: events, tickets and net sales for the period, payment success, upcoming shows. */
export function AdminKpis({
  summary,
  catalog,
  payments,
}: {
  summary: Slot<SalesSummary>;
  catalog: Slot<CatalogInsights>;
  payments: Slot<PaymentHealth>;
}) {
  const { t } = useTranslation('admin-events');
  return (
    <div className="adm-dash-kpis">
      <Kpi
        slot={catalog}
        accent="green"
        icon={<CalendarDays size={20} />}
        label={t('admin-events:dash_kpi_events')}
        figure={(data) => ({
          value: integer.format(data.totals.events),
          hint: t('admin-events:dash_kpi_eventsHint', {
            count: data.eventsByLifecycle.ON_SALE,
            value: integer.format(data.eventsByLifecycle.ON_SALE),
          }),
        })}
      />
      <Kpi
        slot={summary}
        accent="orange"
        icon={<Ticket size={20} />}
        label={t('admin-events:dash_kpi_tickets')}
        figure={(data) => ({
          value: integer.format(data.netTickets),
          change: relativeChange(data.netTickets, data.previous?.netTickets),
        })}
      />
      <Kpi
        slot={summary}
        accent="violet"
        icon={<Banknote size={20} />}
        label={t('admin-events:dashboard_netSales')}
        figure={(data) => ({
          value: (
            <span title={vndDisplay.format(data.netSales ?? 0)}>
              {formatCompactMoney(vndDisplay.convert(data.netSales ?? 0), vndDisplay.currency)}
            </span>
          ),
          change: relativeChange(data.netSales, data.previous?.netSales),
        })}
      />
      <Kpi
        slot={payments}
        accent="teal"
        icon={<ShieldCheck size={20} />}
        label={t('admin-events:dash_kpi_paymentSuccess')}
        figure={(data) => {
          const { initiated, succeeded } = paymentTotals(data);
          return {
            value: initiated > 0 ? formatPercent((succeeded / initiated) * 100) : '—',
            hint: t('admin-events:dash_kpi_paymentHint', {
              succeeded: integer.format(succeeded),
              initiated: integer.format(initiated),
            }),
          };
        }}
      />
      <Kpi
        slot={catalog}
        accent="blue"
        icon={<CalendarClock size={20} />}
        label={t('admin-events:dash_kpi_upcoming')}
        figure={(data) => ({
          value: integer.format(data.totals.upcomingPerformances.next7Days),
          hint: t('admin-events:dash_kpi_upcomingHint', {
            value: integer.format(data.totals.upcomingPerformances.next30Days),
          }),
        })}
      />
    </div>
  );
}
