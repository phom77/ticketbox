import { Download } from 'lucide-react';
import { createPortal } from 'react-dom';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ApiClientError, isRequestCanceled } from '../../../api/client';
import {
  downloadReconciliation,
  getReconciliation,
  type ReconciliationFilters,
  type ReconciliationReport,
  type ReconciliationRow,
} from '../../../api/reconciliation';
import { useToast } from '../../../components/feedback/toast-context';
import {
  Badge,
  Button,
  DataTable,
  EmptyState,
  KpiCard,
  SegmentedControl,
  type DataTableColumn,
} from '../../../components/ui';
import { formatMoney, numberFormatter } from '../../../data/formatters';
import { formatAdminDateTime } from '../../../features/format/adminDateTime';
import { paymentProviderLabel } from '../../../features/format/adminLabels';
import { shiftDate } from '../../../features/reporting/salesPeriod';
import { useReportActionsSlot } from './useReportActionsSlot';
import type { AdminReportFilterValues } from './useAdminReportFilters';

const PAGE_SIZE = 20;
const integer = numberFormatter();
const paymentTones: Record<string, 'success' | 'warning' | 'danger' | 'neutral' | 'info'> = {
  SUCCEEDED: 'success',
  SETTLEMENT_PENDING: 'info',
  READY: 'info',
  CREATED: 'neutral',
  PROCESSING: 'info',
  PENDING_REPORT: 'warning',
  UNKNOWN: 'warning',
  FAILED: 'danger',
  RECONCILIATION_REQUIRED: 'danger',
  REVIEW_REQUIRED: 'warning',
};

type State = { key: string; report?: ReconciliationReport; error?: 'load' | 'denied' };

/** Reports › Reconciliation for admins, driven by the shared filter bar. */
export function AdminReconciliationView({ filters }: { filters: AdminReportFilterValues }) {
  const { t } = useTranslation();
  const toast = useToast();
  const actionsSlot = useReportActionsSlot();
  const [basis, setBasis] = useState<'ATTEMPT' | 'COLLECTION'>('ATTEMPT');
  const [pageIndex, setPageIndex] = useState(0);
  const [retry, setRetry] = useState(0);
  const [state, setState] = useState<State>();
  const [exporting, setExporting] = useState(false);
  const exportRequest = useRef<AbortController>();

  const query = useMemo<ReconciliationFilters>(
    () => ({
      from: filters.from,
      // The API treats the end as exclusive; the bar's end date is inclusive.
      to: filters.error ? filters.to : shiftDate(filters.to, 1),
      basis,
      organizationId: filters.organizationId,
      concertId: filters.eventId,
      unattributed: false,
    }),
    [basis, filters.error, filters.eventId, filters.from, filters.organizationId, filters.to],
  );
  const key = JSON.stringify([query, pageIndex, retry]);
  const current = state?.key === key ? state : undefined;

  useEffect(() => {
    setPageIndex(0);
  }, [filters.from, filters.to, filters.organizationId, filters.eventId, basis]);

  useEffect(() => {
    if (filters.error) return;
    const controller = new AbortController();
    getReconciliation('admin', query, pageIndex, controller.signal)
      .then((report) => {
        if (!controller.signal.aborted) setState({ key, report });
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

  async function download() {
    const controller = new AbortController();
    exportRequest.current?.abort();
    exportRequest.current = controller;
    setExporting(true);
    try {
      const blob = await downloadReconciliation('admin', query, controller.signal);
      if (controller.signal.aborted) return;
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'reconciliation.csv';
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      if (!controller.signal.aborted) toast.error(t('admin-platform:recon_exportError'));
    } finally {
      if (!controller.signal.aborted) setExporting(false);
    }
  }

  const label = (group: string, value: string | null) =>
    value
      ? t(`admin-platform:recon_${group}_${value}`, {
          defaultValue: t('admin-platform:recon_unknownState'),
        })
      : '';
  const columns: DataTableColumn<ReconciliationRow>[] = [
    {
      key: 'order',
      header: t('admin-platform:recon_colOrder'),
      cell: (row) => (
        <span className="admin-reports-primary">
          <strong>{row.concertTitle ?? t('admin-platform:recon_noEvent')}</strong>
          {row.referenceCode ? <small>{row.referenceCode}</small> : null}
          <small>
            {paymentProviderLabel(row.provider)} ·{' '}
            {row.transactionId ?? t('admin-platform:recon_noTransaction')}
          </small>
        </span>
      ),
    },
    {
      key: 'payment',
      header: t('admin-platform:recon_colPayment'),
      cell: (row) => (
        <span className="admin-reports-primary">
          <span>
            <Badge tone={paymentTones[row.paymentState] ?? 'neutral'}>
              {label('payment', row.paymentState)}
            </Badge>
          </span>
          <small>
            {row.orderStatus ? label('order', row.orderStatus) : t('admin-platform:recon_noOrder')}
          </small>
        </span>
      ),
    },
    {
      key: 'started',
      header: t('admin-platform:recon_colStarted'),
      cell: (row) => formatAdminDateTime(row.attemptedAt),
    },
    {
      key: 'verified',
      header: t('admin-platform:recon_colVerified'),
      cell: (row) => formatAdminDateTime(row.verifiedAt),
    },
    {
      key: 'collected',
      header: t('admin-platform:recon_colCollected'),
      numeric: true,
      cell: (row) => (row.collectedAmount == null ? '—' : formatMoney(row.collectedAmount, 'VND')),
    },
    {
      key: 'refund',
      header: t('admin-platform:recon_colRefund'),
      numeric: true,
      cell: (row) =>
        row.refundAmount == null ? (
          t('admin-platform:recon_noRefund')
        ) : (
          <span className="admin-reports-primary" data-align="end">
            <span>{formatMoney(row.refundAmount, 'VND')}</span>
            {row.refundReference ? <small>{row.refundReference}</small> : null}
          </span>
        ),
    },
    {
      key: 'sync',
      header: t('admin-platform:recon_colSync'),
      cell: (row) =>
        row.receivedAt ? formatAdminDateTime(row.receivedAt) : t('operations-reports:awaitingSync'),
    },
  ];

  if (filters.error) return null;
  if (current?.error) {
    return (
      <div role="alert">
        <EmptyState
          title={t(
            current.error === 'denied'
              ? 'operations-reports:unavailableView'
              : 'admin-platform:recon_error',
          )}
          action={
            current.error === 'load' ? (
              <Button
                size="sm"
                onClick={() => {
                  setState(undefined);
                  setRetry((value) => value + 1);
                }}
              >
                {t('operations-reports:retry')}
              </Button>
            ) : undefined
          }
        />
      </div>
    );
  }
  const report = current?.report;
  return (
    <>
      <div className="admin-reports-recon-head">
        <span className="admin-reports-note">{t('admin-platform:recon_basis')}</span>
        <SegmentedControl
          label={t('admin-platform:recon_basis')}
          value={basis}
          onChange={setBasis}
          options={[
            { value: 'ATTEMPT', label: t('admin-platform:recon_basisAttempt') },
            { value: 'COLLECTION', label: t('admin-platform:recon_basisCollection') },
          ]}
        />
      </div>
      {actionsSlot
        ? createPortal(
            <Button
              icon={<Download size={16} aria-hidden="true" />}
              disabled={!report || exporting}
              onClick={() => void download()}
            >
              {t(exporting ? 'admin-platform:recon_exporting' : 'admin-platform:recon_export')}
            </Button>,
            actionsSlot,
          )
        : null}
      {report ? (
        <div className="admin-reports-kpis">
          <KpiCard
            label={t('admin-platform:recon_transactions')}
            value={integer.format(report.totals.transactions)}
          />
          <KpiCard
            label={t('admin-platform:recon_paidSales')}
            value={formatMoney(report.totals.paidOrderSales, 'VND')}
          />
          <KpiCard
            label={t('admin-platform:recon_verified')}
            value={formatMoney(report.totals.verifiedCollections, 'VND')}
          />
          <KpiCard
            label={t('admin-platform:recon_pendingSync')}
            value={integer.format(report.totals.missingSnapshots)}
          />
          <KpiCard
            label={t('admin-platform:recon_latestSync')}
            value={formatAdminDateTime(report.totals.latestSnapshot)}
          />
        </div>
      ) : null}
      <DataTable
        caption={t('admin-platform:recon_caption')}
        columns={columns}
        rows={report?.content ?? []}
        rowKey={(row) => `${row.intentId}:${row.orderId}`}
        loading={!report}
        filtered={!!(filters.organizationId || filters.eventId)}
        empty={<p>{t('admin-platform:recon_empty')}</p>}
        pagination={{
          page: pageIndex,
          size: report?.size ?? PAGE_SIZE,
          total: report?.totals.transactions ?? 0,
          onPageChange: setPageIndex,
        }}
      />
    </>
  );
}
