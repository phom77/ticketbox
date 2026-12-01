import { Download, RefreshCw } from 'lucide-react';
import { paymentProviderLabel } from '../format/adminLabels';
import { createPortal } from 'react-dom';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router-dom';
import { ApiClientError, isRequestCanceled } from '../../api/client';
import { getApprovedOrganizations, type ApprovedOrganization } from '../../api/organizations';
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
} from '../../api/sales';
import { useToast } from '../../components/feedback/toast-context';
import { BreakdownTabs } from './BreakdownTabs';
import { SalesHeadline } from './SalesReport';
import { allowedGroupings } from './salesFormat';
import type { AdminReportFilterValues } from './useAdminReportFilters';
import { defaultGrouping, periodDays } from './salesPeriod';
import { vndDisplay as vnd } from './useDisplayMoney';
import './reporting.css';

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
  // The Export button sits in the shared filter bar, which renders just above this tab.
  const [actionsSlot, setActionsSlot] = useState<HTMLElement | null>(null);
  useEffect(() => setActionsSlot(document.getElementById('admin-report-actions')), []);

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
      getAdminSalesSummary(scope, controller.signal),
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
    <div className="sales-report">
      {actionsSlot
        ? createPortal(
            <button
              className="admin-secondary-action"
              type="button"
              disabled={exporting || !loaded}
              onClick={() => void download()}
            >
              <Download size={16} aria-hidden />
              {t('operations-reports:salesExport_csv')}
            </button>,
            actionsSlot,
          )
        : null}

      {error ? null : !current ? (
        <p role="status">{t('operations-reports:salesLoading')}</p>
      ) : !loaded ? (
        <div className="state-panel" role="alert">
          <p>{t(`operations-reports:salesError_${(current as { error: string }).error}`)}</p>
          {(current as { error: string }).error === 'denied' ? (
            <Link to="/admin" className="admin-secondary-action">
              {t('operations-reports:backToDashboard')}
            </Link>
          ) : (
            <button
              className="admin-secondary-action"
              type="button"
              onClick={() => {
                setState(undefined);
                setAttempt((value) => value + 1);
              }}
            >
              <RefreshCw size={16} aria-hidden /> {t('operations-reports:salesRetry')}
            </button>
          )}
        </div>
      ) : (
        <>
          <SalesHeadline
            summary={loaded.summary}
            trend={loaded.trend}
            days={days}
            display={vnd}
            onGrouping={(next: SalesGrouping) => update({ groupBy: next })}
          />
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
                      rows: loaded.organizations.rows.map((row) => ({
                        ...row,
                        label: names.get(row.key ?? '') ?? row.label,
                      })),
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
                rows: loaded.providers.rows.map((row) => ({
                  ...row,
                  label:
                    row.label === 'UNKNOWN'
                      ? t('operations-reports:salesProviderUnknown')
                      : paymentProviderLabel(row.label),
                })),
              },
            ]}
          />
        </>
      )}
    </div>
  );
}
