import { Banknote, Download, Percent, ReceiptText, RefreshCw, Ticket, Undo2 } from 'lucide-react';
import { paymentProviderLabel } from '../../../features/format/adminLabels';
import { createPortal } from 'react-dom';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import { ApiClientError, isRequestCanceled } from '../../../api/client';
import { getApprovedOrganizations, type ApprovedOrganization } from '../../../api/organizations';
import {
  exportAdminSalesReport,
  getAdminSalesBreakdown,
  getAdminSalesSummary,
  getAdminSalesTrend,
  type AdminSalesQuery,
  type SalesBreakdown,
  type SalesGrouping,
  type SalesSummary,
  type SalesTrend,
} from '../../../api/sales';
import { useToast } from '../../../components/feedback/toast-context';
import { WorkspaceSelect } from '../../../components/WorkspaceSelect';
import { Badge, Button, ButtonLink, EmptyState, KpiCard } from '../../../components/ui';
import { allowedGroupings, formatPercent, integer } from '../../../features/reporting/salesFormat';
import { defaultGrouping, periodDays } from '../../../features/reporting/salesPeriod';
import { vndDisplay as vnd } from '../../../features/reporting/useDisplayMoney';
import { relativeChange } from '../dashboard/relativeChange';
import { BreakdownTabs } from './BreakdownTabs';
import { TicketShareCard, TopEventsCard } from './SalesInsightCards';
import { SalesTrendCard } from './SalesTrendCard';
import { useReportActionsSlot } from './useReportActionsSlot';
import type { AdminReportFilterValues } from './useAdminReportFilters';
import './adminReports.css';

type Loaded = {
  key: string;
  summary: SalesSummary;
  trend: SalesTrend;
  organizations: SalesBreakdown;
  events: SalesBreakdown;
  providers: SalesBreakdown;
};
type State = { key: string; error: 'load' | 'denied' | 'period' | 'notFound' } | Loaded | undefined;

/** Reports › Sales for platform admins. The period, organization and event come from the shared filter bar. */
export function AdminSalesReport({
  filters,
}: {
  filters: Pick<AdminReportFilterValues, 'from' | 'to' | 'organizationId' | 'eventId' | 'error'>;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const { from, to, organizationId, eventId, error } = filters;
  const days = error ? 1 : periodDays(from, to);
  const requestedGroupBy = params.get('groupBy');
  const groupBy =
    allowedGroupings(days).find((option) => option === requestedGroupBy) ?? defaultGrouping(days);
  const [state, setState] = useState<State>();
  const [attempt, setAttempt] = useState(0);
  const [organizations, setOrganizations] = useState<ApprovedOrganization[]>([]);
  const [exporting, setExporting] = useState(false);
  const exportRequest = useRef<AbortController>();
  // The Export button sits in the page header's action slot.
  const actionsSlot = useReportActionsSlot();

  const scope: AdminSalesQuery = useMemo(
    () => ({
      from,
      to,
      organizationId: organizationId || undefined,
      eventId: eventId || undefined,
    }),
    [from, to, organizationId, eventId],
  );
  const key = `${organizationId}|${eventId}|${from}|${to}|${groupBy}|${attempt}`;

  const update = useCallback(
    (changes: Record<string, string | undefined>) => {
      const next = new URLSearchParams(params);
      for (const [name, value] of Object.entries(changes)) {
        if (value) next.set(name, value);
        else next.delete(name);
      }
      setParams(next, { replace: true });
    },
    [params, setParams],
  );

  useEffect(() => {
    const controller = new AbortController();
    getApprovedOrganizations(controller.signal)
      .then(setOrganizations)
      .catch(() => undefined);
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (error) return;
    const controller = new AbortController();
    Promise.all([
      getAdminSalesSummary(scope, controller.signal, { compare: 'previous' }),
      getAdminSalesTrend(scope, groupBy, controller.signal),
      getAdminSalesBreakdown(scope, 'organization', controller.signal),
      getAdminSalesBreakdown(scope, 'event', controller.signal),
      getAdminSalesBreakdown(scope, 'provider', controller.signal),
    ])
      .then(([summary, trend, organizationRows, events, providers]) => {
        if (!controller.signal.aborted) {
          setState({ key, summary, trend, organizations: organizationRows, events, providers });
        }
      })
      .catch((failure: unknown) => {
        if (controller.signal.aborted || isRequestCanceled(failure)) return;
        const status = failure instanceof ApiClientError ? failure.status : 0;
        setState({
          key,
          error:
            status === 403
              ? 'denied'
              : status === 404
                ? 'notFound'
                : status === 400
                  ? 'period'
                  : 'load',
        });
      });
    return () => controller.abort();
  }, [scope, groupBy, key, error]);

  useEffect(() => () => exportRequest.current?.abort(), []);

  const current = state && state.key === key ? state : undefined;
  const loaded = current && 'summary' in current ? current : undefined;
  const names = useMemo(
    () => new Map(organizations.map((organization) => [organization.id, organization.name])),
    [organizations],
  );

  const organizationRows = (loaded?.organizations.rows ?? []).map((row) => ({
    ...row,
    label: names.get(row.key ?? '') ?? row.label,
  }));
  const providerRows = (loaded?.providers.rows ?? []).map((row) => ({
    ...row,
    label:
      row.label === 'UNKNOWN'
        ? t('operations-reports:salesProviderUnknown')
        : paymentProviderLabel(row.label),
  }));

  async function download() {
    const controller = new AbortController();
    exportRequest.current?.abort();
    exportRequest.current = controller;
    setExporting(true);
    try {
      const result = await exportAdminSalesReport(scope, controller.signal);
      if (controller.signal.aborted) return;
      const url = URL.createObjectURL(result.blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = result.filename ?? `platform-sales-${from}-to-${to}.csv`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      if (!controller.signal.aborted) toast.error(t('operations-reports:salesExportError'));
    } finally {
      if (!controller.signal.aborted) setExporting(false);
    }
  }

  return (
    <div className="admin-reports-body">
      {actionsSlot
        ? createPortal(
            <Button
              icon={<Download size={16} aria-hidden="true" />}
              disabled={exporting || !loaded}
              onClick={() => void download()}
            >
              {t('operations-reports:salesExport_csv')}
            </Button>,
            actionsSlot,
          )
        : null}

      {error ? null : !current ? (
        <p role="status">{t('operations-reports:salesLoading')}</p>
      ) : !loaded ? (
        <div role="alert">
          <EmptyState
            icon={<RefreshCw size={22} aria-hidden="true" />}
            title={t(`operations-reports:salesError_${(current as { error: string }).error}`)}
            action={
              (current as { error: string }).error === 'denied' ? (
                <ButtonLink to="/admin" size="sm">
                  {t('operations-reports:backToDashboard')}
                </ButtonLink>
              ) : (
                <Button
                  size="sm"
                  onClick={() => {
                    setState(undefined);
                    setAttempt((value) => value + 1);
                  }}
                >
                  {t('operations-reports:salesRetry')}
                </Button>
              )
            }
          />
        </div>
      ) : (
        <>
          <div className="admin-reports-kpis" aria-label={t('operations-reports:salesSummary')}>
            <KpiCard
              icon={<Banknote size={18} />}
              label={t('operations-reports:salesNet')}
              value={vnd.format(loaded.summary.netSales ?? 0)}
              change={relativeChange(loaded.summary.netSales, loaded.summary.previous?.netSales)}
              hint={t('operations-reports:salesGrossHint', {
                value: vnd.format(loaded.summary.grossSales ?? 0),
              })}
            />
            <KpiCard
              icon={<Ticket size={18} />}
              label={t('operations-reports:salesNetTickets')}
              value={integer.format(loaded.summary.netTickets)}
              change={relativeChange(
                loaded.summary.netTickets,
                loaded.summary.previous?.netTickets,
              )}
              hint={t('operations-reports:salesTicketsHint', {
                sold: integer.format(loaded.summary.ticketsSold),
                refunded: integer.format(loaded.summary.ticketsRefunded),
              })}
            />
            <KpiCard
              icon={<ReceiptText size={18} />}
              label={t('operations-reports:salesOrders')}
              value={integer.format(loaded.summary.orders)}
              change={relativeChange(loaded.summary.orders, loaded.summary.previous?.orders)}
            />
            <KpiCard
              icon={<Undo2 size={18} />}
              label={t('operations-reports:salesRefunds')}
              value={vnd.format(loaded.summary.refunds ?? 0)}
              change={relativeChange(loaded.summary.refunds, loaded.summary.previous?.refunds)}
              lowerIsBetter
            />
            {loaded.summary.sellThrough !== undefined ? (
              <KpiCard
                icon={<Percent size={18} />}
                label={t('operations-reports:salesSellThrough')}
                value={formatPercent(loaded.summary.sellThrough)}
                hint={
                  loaded.summary.capacity !== undefined
                    ? t('operations-reports:salesCapacityNote', {
                        capacity: integer.format(loaded.summary.capacity),
                      })
                    : undefined
                }
              />
            ) : null}
          </div>
          <div className="admin-reports-section-head">
            <h2 className="admin-reports-section-title">{t('operations-reports:salesTrends')}</h2>
            {loaded.summary.provisional ? (
              <Badge tone="info">{t('operations-reports:salesProvisionalRow')}</Badge>
            ) : null}
            <label className="admin-reports-field admin-reports-group">
              <span>{t('operations-reports:salesGroupBy')}</span>
              <WorkspaceSelect
                label={t('operations-reports:salesGroupBy')}
                value={loaded.trend.groupBy}
                onChange={(next) => update({ groupBy: next as SalesGrouping })}
                options={allowedGroupings(days).map((option) => ({
                  value: option,
                  label: t(`operations-reports:salesGroup_${option}`),
                }))}
              />
            </label>
          </div>
          <div className="admin-reports-grid">
            <SalesTrendCard trend={loaded.trend} kind="revenue" />
            <SalesTrendCard trend={loaded.trend} kind="tickets" />
          </div>
          <div className="admin-reports-grid">
            <TopEventsCard events={loaded.events.rows} />
            <TicketShareCard
              providers={providerRows}
              organizations={organizationId ? undefined : organizationRows}
            />
          </div>
          <BreakdownTabs
            label={t('operations-reports:salesBreakdowns')}
            display={vnd}
            zone={loaded.summary.timezone}
            tabs={[
              ...(organizationId
                ? []
                : [
                    {
                      id: 'organization',
                      label: t('operations-reports:salesColOrganization'),
                      first: t('operations-reports:salesColOrganization'),
                      rows: organizationRows,
                    },
                  ]),
              {
                id: 'event',
                label: t('operations-reports:salesColEvent'),
                first: t('operations-reports:salesColEvent'),
                rows: loaded.events.rows,
              },
              {
                id: 'provider',
                label: t('operations-reports:salesColProvider'),
                first: t('operations-reports:salesColProvider'),
                rows: providerRows,
              },
            ]}
          />
        </>
      )}
    </div>
  );
}
