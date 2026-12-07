import { useTranslation } from 'react-i18next';
import type { ReconciliationRow } from '../../api/reconciliation';
import { Badge, type DataTableColumn } from '../../components/ui';
import { formatMoney } from '../../data/formatters';
import { formatAdminDateTime } from '../format/adminDateTime';
import { paymentProviderLabel } from '../format/adminLabels';

export const paymentTones: Record<string, 'success' | 'warning' | 'danger' | 'neutral' | 'info'> = {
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

/** The transaction table of a reconciliation report; the same columns serve Admin and Organizer. */
export function useReconciliationColumns(): DataTableColumn<ReconciliationRow>[] {
  const { t } = useTranslation();
  const label = (group: string, value: string | null) =>
    value
      ? t(`admin-platform:recon_${group}_${value}`, {
          defaultValue: t('admin-platform:recon_unknownState'),
        })
      : '';
  return [
    {
      key: 'order',
      header: t('admin-platform:recon_colOrder'),
      cell: (row) => (
        <span className="reports-primary">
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
      cell: (row) => {
        // The usual outcome (payment processed, order paid) is one badge; the order status is shown only
        // when it tells something the payment state does not.
        if (row.paymentState === 'SUCCEEDED' && row.orderStatus === 'PAID') {
          return <Badge tone="success">{label('order', 'PAID')}</Badge>;
        }
        return (
          <span className="reports-primary">
            <span>
              <Badge tone={paymentTones[row.paymentState] ?? 'neutral'}>
                {label('payment', row.paymentState)}
              </Badge>
            </span>
            <small>
              {row.orderStatus
                ? t('admin-platform:recon_orderLine', { status: label('order', row.orderStatus) })
                : t('admin-platform:recon_noOrder')}
            </small>
          </span>
        );
      },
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
          <span className="reports-primary" data-align="end">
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
}
