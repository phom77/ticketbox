import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { updateAdminTicketStatus, type OrderSupportDetails } from '../../../api/admin';
import { ActionMenu } from '../../../components/admin/ActionMenu';
import { AdminConfirmDialog } from '../../../components/admin/AdminConfirmDialog';
import { DataTable, type DataTableColumn } from '../../../components/admin/DataTable';
import { useToast } from '../../../components/feedback/toast-context';
import { formatAdminDateTime } from '../../../features/format/adminDateTime';
import { CopyableId } from './CopyableId';
import { TicketStatusBadge } from './orderLabels';

type OrderTicket = OrderSupportDetails['tickets'][number];
const statuses = ['VALID', 'USED', 'CANCELLED', 'TRANSFERRED'] as const;

/** Issued tickets; every status change goes through a confirmation that records a reason. */
export function AdminTicketsTable({
  tickets,
  onChanged,
}: {
  tickets: OrderTicket[];
  onChanged: (ticketId: string, status: OrderTicket['status']) => void;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const [pending, setPending] = useState<{ ticket: OrderTicket; status: string } | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  async function apply() {
    if (!pending || busy) return;
    setBusy(true);
    try {
      const result = await updateAdminTicketStatus(
        pending.ticket.id,
        pending.status,
        'admin',
        reason.trim(),
      );
      onChanged(pending.ticket.id, result.data.status);
      toast.success(t('admin-orders:ticketChanged'));
    } catch {
      toast.error(t('admin-orders:ticketChangeFailed'));
    } finally {
      setBusy(false);
      setPending(null);
      setReason('');
    }
  }

  const columns: DataTableColumn<OrderTicket>[] = [
    {
      key: 'ticket',
      header: t('admin-orders:colTicket'),
      cell: (ticket) => (
        <CopyableId value={ticket.referenceCode ?? ticket.id} label={t('admin-orders:ticketId')} />
      ),
    },
    {
      key: 'status',
      header: t('admin-orders:colStatus'),
      cell: (ticket) => <TicketStatusBadge status={ticket.status} />,
    },
    {
      key: 'issued',
      header: t('admin-orders:colIssued'),
      cell: (ticket) => formatAdminDateTime(ticket.issuedAt),
    },
    {
      key: 'actions',
      header: t('admin-orders:colActions'),
      hideHeader: true,
      interactive: true,
      align: 'end',
      cell: (ticket) => (
        <ActionMenu<string>
          variant="overflow"
          label={t('admin-orders:changeStatus')}
          ariaLabel={t('admin-orders:changeStatusFor', {
            ticket: ticket.referenceCode ?? ticket.id,
          })}
          options={statuses.map((value) => ({
            value,
            label: t(`admin-orders:ticket_${value}`),
            disabled: value === ticket.status,
            destructive: value === 'CANCELLED',
          }))}
          onSelect={(status) => setPending({ ticket, status })}
        />
      ),
    },
  ];

  return (
    <>
      <DataTable<OrderTicket>
        caption={t('admin-orders:sectionTickets')}
        columns={columns}
        rows={tickets}
        rowKey={(ticket) => ticket.id}
        empty={<p>{t('admin-orders:noTickets')}</p>}
      />
      {pending ? (
        <AdminConfirmDialog
          title={t('admin-orders:ticketConfirmTitle')}
          description={t('admin-orders:ticketConfirmBody', {
            ticket: pending.ticket.referenceCode ?? pending.ticket.id,
            status: t(`admin-orders:ticket_${pending.status}`),
          })}
          confirmLabel={t('admin-orders:ticketConfirm')}
          destructive={pending.status === 'CANCELLED'}
          loading={busy}
          confirmDisabled={!reason.trim()}
          onConfirm={() => void apply()}
          onClose={() => {
            setPending(null);
            setReason('');
          }}
        >
          <label className="admin-field">
            <span>{t('admin-orders:ticketReason')}</span>
            <textarea
              value={reason}
              maxLength={500}
              rows={3}
              required
              placeholder={t('admin-orders:ticketReasonPlaceholder')}
              onChange={(event) => setReason(event.target.value)}
            />
          </label>
        </AdminConfirmDialog>
      ) : null}
    </>
  );
}
