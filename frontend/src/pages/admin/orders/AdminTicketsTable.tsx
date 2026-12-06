import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { updateAdminTicketStatus, type OrderSupportDetails } from '../../../api/admin';
import { useToast } from '../../../components/feedback/toast-context';
import {
  ConfirmDialog,
  CopyableId,
  DataTable,
  Field,
  Menu,
  TextArea,
  type DataTableColumn,
} from '../../../components/ui';
import { formatAdminDateTime } from '../../../features/format/adminDateTime';
import { TicketStatusBadge } from '../../../features/orders/orderLabels';
import { shortId } from '../../../features/orders/shortId';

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
      cell: (ticket) => {
        const value = ticket.referenceCode ?? ticket.id;
        return (
          <CopyableId value={value} display={shortId(value)} label={t('admin-orders:ticketId')} />
        );
      },
    },
    {
      key: 'status',
      header: t('admin-orders:colStatus'),
      cell: (ticket) => <TicketStatusBadge status={ticket.status} />,
    },
    {
      key: 'issued',
      header: t('admin-orders:colIssued'),
      mono: true,
      cell: (ticket) => formatAdminDateTime(ticket.issuedAt),
    },
    {
      key: 'actions',
      header: t('admin-orders:colActions'),
      hideHeader: true,
      interactive: true,
      align: 'end',
      cell: (ticket) => (
        <Menu<string>
          appearance="overflow"
          label={t('admin-orders:changeStatus')}
          ariaLabel={t('admin-orders:changeStatusFor', {
            ticket: ticket.referenceCode ?? ticket.id,
          })}
          items={statuses.map((value) => ({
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
        <ConfirmDialog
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
          <Field label={t('admin-orders:ticketReason')} required>
            <TextArea
              value={reason}
              maxLength={500}
              rows={3}
              placeholder={t('admin-orders:ticketReasonPlaceholder')}
              onChange={(event) => setReason(event.target.value)}
            />
          </Field>
        </ConfirmDialog>
      ) : null}
    </>
  );
}
