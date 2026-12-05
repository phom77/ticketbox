import { Download } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import { getAdminConcerts } from '../../api/admin';
import { ApiClientError, isRequestCanceled } from '../../api/client';
import {
  downloadReconciliation,
  getReconciliation,
  type ReconciliationFilters,
  type ReconciliationReport,
} from '../../api/reconciliation';
import { useToast } from '../../components/feedback/toast-context';
import {
  Button,
  Callout,
  DataTable,
  EmptyState,
  FilterBar,
  Page,
  PageHeader,
  SegmentedControl,
  StatTile,
} from '../../components/ui';
import { formatMoney, numberFormatter } from '../../data/formatters';
import { formatAdminDateTime } from '../../features/format/adminDateTime';
import { GrantAccessState } from '../../features/organizations/OrganizationProvider';
import { ReportEventPicker } from '../../features/reporting/ReportEventPicker';
import { ReportPeriodPicker } from '../../features/reporting/ReportPeriodPicker';
import { useReconciliationColumns } from '../../features/reporting/reconciliationColumns';
import {
  periodError,
  presetRange,
  reportingToday,
  shiftDate,
} from '../../features/reporting/salesPeriod';
import '../../features/reporting/reports.css';

const integer = numberFormatter();

type Basis = ReconciliationFilters['basis'];
type State = { key: string; report?: ReconciliationReport; error?: 'load' | 'denied' };

/**
 * The organizer's payment reconciliation, inside Reports (embedded) or on its own page. The start date is
 * included and the end date excluded in the address; the picker shows the last included day.
 */
export function ReconciliationPage({ embedded = false }: { embedded?: boolean }) {
  const scope = 'organizer';
  const { t } = useTranslation();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const today = useMemo(() => reportingToday(), []);
  const defaults = useMemo(() => presetRange('last30', today), [today]);
  const from = params.get('from') ?? defaults.from;
  const to = params.get('to') ?? shiftDate(defaults.to, 1);
  const lastDay = shiftDate(to, -1);
  const basis: Basis = params.get('basis') === 'COLLECTION' ? 'COLLECTION' : 'ATTEMPT';
  const concertId = params.get('concertId') ?? '';
  const eventId = params.get('eventId') ?? '';
  const requestedPage = Number(params.get('page'));
  const pageIndex =
    Number.isInteger(requestedPage) && requestedPage >= 0 && requestedPage <= 2147483647
      ? requestedPage
      : 0;
  const problem = periodError(from, lastDay);
  const query = useMemo<ReconciliationFilters>(
    () => ({ from, to, basis, organizationId: '', concertId, eventId, unattributed: false }),
    [from, to, basis, concertId, eventId],
  );
  const [retry, setRetry] = useState(0);
  const key = JSON.stringify([query, pageIndex, retry]);
  const [state, setState] = useState<State>();
  const current = state?.key === key ? state : undefined;
  const report = current?.report;
  const [exporting, setExporting] = useState(false);
  const [pickerError, setPickerError] = useState(false);
  const exportRequest = useRef<AbortController>();
  const columns = useReconciliationColumns();

  useEffect(() => {
    if (problem) return;
    const controller = new AbortController();
    getReconciliation(scope, query, pageIndex, controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) setState({ key, report: result });
      })
      .catch((failure: unknown) => {
        if (controller.signal.aborted || isRequestCanceled(failure)) return;
        setState({
          key,
          error: failure instanceof ApiClientError && failure.status === 403 ? 'denied' : 'load',
        });
      });
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  useEffect(() => () => exportRequest.current?.abort(), []);

  function update(changes: Record<string, string | undefined>) {
    const next = new URLSearchParams(params);
    for (const [name, value] of Object.entries(changes)) {
      if (value) next.set(name, value);
      else next.delete(name);
    }
    next.delete('page');
    setParams(next);
  }

  function setPage(index: number) {
    const next = new URLSearchParams(params);
    if (index > 0) next.set('page', String(index));
    else next.delete('page');
    setParams(next);
  }

  async function download() {
    const controller = new AbortController();
    exportRequest.current?.abort();
    exportRequest.current = controller;
    setExporting(true);
    try {
      const blob = await downloadReconciliation(scope, query, controller.signal);
      if (controller.signal.aborted) return;
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'reconciliation.csv';
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (failure) {
      if (controller.signal.aborted) return;
      if (failure instanceof ApiClientError && failure.status === 403) {
        setState({ key, error: 'denied' });
        return;
      }
      toast.error(t('admin-platform:recon_exportError'));
    } finally {
      if (!controller.signal.aborted) setExporting(false);
    }
  }

  const filtered = !!(concertId || eventId);
  const body = (() => {
    if (current?.error === 'denied')
      return (
        <GrantAccessState
          grants={['FINANCE']}
          title={t('shared:accessReportTitle')}
          description={t('operations-reports:financeAccess')}
        />
      );
    if (current?.error === 'load')
      return (
        <div role="alert">
          <EmptyState
            title={t('admin-platform:recon_error')}
            action={
              <Button
                size="sm"
                onClick={() => {
                  setState(undefined);
                  setRetry((value) => value + 1);
                }}
              >
                {t('operations-reports:retry')}
              </Button>
            }
          />
        </div>
      );
    if (problem) return null;
    return (
      <>
        {report ? (
          <div
            className="reports-stats"
            role="group"
            aria-label={t('admin-platform:recon_caption')}
          >
            <StatTile
              label={t('admin-platform:recon_transactions')}
              value={integer.format(report.totals.transactions)}
            />
            <StatTile
              label={t('admin-platform:recon_paidSales')}
              value={formatMoney(report.totals.paidOrderSales, 'VND')}
            />
            <StatTile
              label={t('admin-platform:recon_verified')}
              value={formatMoney(report.totals.verifiedCollections, 'VND')}
            />
            <StatTile
              label={t('admin-platform:recon_pendingSync')}
              value={integer.format(report.totals.missingSnapshots)}
              tone={report.totals.missingSnapshots > 0 ? 'warning' : undefined}
            />
            <StatTile
              label={t('admin-platform:recon_latestSync')}
              value={
                report.totals.latestSnapshot
                  ? formatAdminDateTime(report.totals.latestSnapshot)
                  : '—'
              }
            />
          </div>
        ) : null}
        <DataTable
          caption={t('admin-platform:recon_caption')}
          columns={columns}
          rows={report?.content ?? []}
          rowKey={(row) => `${row.intentId}:${row.orderId}`}
          loading={!report}
          filtered={filtered}
          empty={<p>{t('admin-platform:recon_empty')}</p>}
          pagination={{
            page: pageIndex,
            size: report?.size ?? 20,
            total: report?.totals.transactions ?? 0,
            onPageChange: setPage,
          }}
        />
      </>
    );
  })();

  const content = (
    <div className="reports-body">
      <section className="reports-filters" aria-label={t('admin-platform:recon_caption')}>
        <FilterBar
          chips={
            eventId
              ? [
                  {
                    key: 'event',
                    label: t('operations-reports:reconciliationEventFilter'),
                    onRemove: () => update({ eventId: undefined }),
                  },
                ]
              : []
          }
        >
          <ReportPeriodPicker
            from={from}
            to={lastDay}
            today={today}
            invalid={!!problem}
            onApply={(range) => update({ from: range.from, to: shiftDate(range.to, 1) })}
          />
          <div className="reports-field">
            <span>{t('admin-platform:recon_basis')}</span>
            <SegmentedControl
              label={t('admin-platform:recon_basis')}
              value={basis}
              onChange={(next) => update({ basis: next === 'ATTEMPT' ? undefined : next })}
              options={[
                { value: 'ATTEMPT', label: t('admin-platform:recon_basisAttempt') },
                { value: 'COLLECTION', label: t('admin-platform:recon_basisCollection') },
              ]}
            />
          </div>
          <label className="reports-field">
            <span>{t('operations-reports:concert')}</span>
            <ReportEventPicker
              label={t('operations-reports:concert')}
              allLabel={t('operations-reports:allConcerts')}
              placeholder={t('operations-reports:searchConcerts')}
              value={concertId}
              onError={setPickerError}
              load={(term, signal) =>
                getAdminConcerts(0, 200, undefined, signal, scope, term).then((page) =>
                  page.content.map(({ id, title }) => ({ id, title })),
                )
              }
              onChange={(id) => update({ concertId: id || undefined })}
            />
          </label>
          <Button
            icon={<Download size={16} aria-hidden="true" />}
            disabled={!report || exporting}
            onClick={() => void download()}
          >
            {t(exporting ? 'admin-platform:recon_exporting' : 'admin-platform:recon_export')}
          </Button>
        </FilterBar>
        <p className="reports-note">{t('operations-reports:reconciliationPeriod')}</p>
        {problem ? (
          <Callout
            tone="warning"
            role="alert"
            title={t('operations-reports:reconciliationInvalidPeriod')}
          />
        ) : null}
        {pickerError ? (
          <p className="reports-note" role="status">
            {t('operations-reports:concertsError')}
          </p>
        ) : null}
      </section>
      {body}
    </div>
  );

  if (embedded) return content;
  return (
    <Page>
      <PageHeader title={t('organizer:reconciliationPage_doiSoatThanhToan')} />
      {content}
    </Page>
  );
}
