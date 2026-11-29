import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  updateAdminTicketStatus,
  type ManagementApiScope,
  type OrderSupportDetails,
} from '../../../api/admin';
import { ActionMenu } from '../../../components/admin/ActionMenu';
import { AdminConfirmDialog } from '../../../components/admin/AdminConfirmDialog';
import { useToast } from '../../../components/feedback/toast-context';
import { formatAdminDateTime } from '../../../features/format/adminDateTime';
import { StatusBadge } from './StatusBadge';
import { ticketStatusOptions, ticketStatusVariant } from './orderFormat';

type OrderTicket = OrderSupportDetails['tickets'][number];

/** The tickets of one order, with a confirmed status change for people who may manage them. */
export function OrderTicketsTable({
  tickets,
  scope,
  canManage,
  onChanged,
}: {
  tickets: OrderTicket[];
  scope: ManagementApiScope;
  canManage: boolean;
  onChanged: (ticketId: string, status: OrderTicket['status']) => void;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const [pending, setPending] = useState<{ ticket: OrderTicket; status: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [reason, setReason] = useState('');
  const reasonRequired = scope === 'admin';

  if (!tickets.length) return <p>{t('admin:orderSupportSections_chuaCoVeDuocPhatHanh')}</p>;

  async function apply() {
    if (!pending || busy) return;
    setBusy(true);
    try {
      const result = await updateAdminTicketStatus(
        pending.ticket.id,
        pending.status,
        scope,
        reason.trim() || undefined,
      );
      onChanged(pending.ticket.id, result.data.status);
      toast.success(t('admin:adminOrdersPage_capNhatTrangThaiVeThanhCong'));
    } catch {
      toast.error(t('admin:adminOrdersPage_capNhatTrangThaiVeThatBai'));
    } finally {
      setBusy(false);
      setPending(null);
      setReason('');
    }
  }

  return (
    <>
      <div className="admin-table-wrap">
        <table className="admin-table">
          <thead>
            <tr>
              <th scope="col">{t('admin:orderSupportSections_maVe')}</th>
              <th scope="col">{t('admin:orderSupportSections_trangThai')}</th>
              <th scope="col">{t('admin:orderSupportSections_phatHanhLuc')}</th>
              {canManage ? (
                <th scope="col">
                  <span className="sr-only">{t('admin:adminOrdersPage_thaoTac')}</span>
                </th>
              ) : null}
            </tr>
          </thead>
          <tbody>
            {tickets.map((ticket) => (
              <tr key={ticket.id}>
                <td>{ticket.referenceCode ?? '—'}</td>
                <td>
                  <StatusBadge label={ticket.status} variant={ticketStatusVariant(ticket.status)} />
                </td>
                <td>{formatAdminDateTime(ticket.issuedAt)}</td>
                {canManage ? (
                  <td>
                    <ActionMenu<string>
                      variant="overflow"
                      label={t('admin:ops_ticketChangeStatus')}
                      ariaLabel={t('admin:ops_ticketChangeStatusFor', {
                        ticket: ticket.referenceCode ?? ticket.id,
                      })}
                      options={ticketStatusOptions().map((option) => ({
                        ...option,
                        disabled: option.value === ticket.status,
                        destructive: option.value === 'CANCELLED',
                      }))}
                      onSelect={(status) => setPending({ ticket, status })}
                    />
                  </td>
                ) : null}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {pending ? (
        <AdminConfirmDialog
          title={t('admin:ops_ticketConfirmTitle')}
          description={t('admin:ops_ticketConfirmBody', {
            ticket: pending.ticket.referenceCode ?? pending.ticket.id,
            status: t(`status_${pending.status}`, { defaultValue: pending.status }),
          })}
          confirmLabel={t('admin:ops_ticketConfirm')}
          destructive={pending.status === 'CANCELLED'}
          loading={busy}
          confirmDisabled={reasonRequired && !reason.trim()}
          onConfirm={() => void apply()}
          onClose={() => {
            setPending(null);
            setReason('');
          }}
        >
          {reasonRequired ? (
            <label className="admin-field">
              <span>{t('admin:ops_ticketReasonLabel')}</span>
              <textarea
                value={reason}
                maxLength={500}
                rows={3}
                required
                placeholder={t('admin:ops_ticketReasonPlaceholder')}
                onChange={(event) => setReason(event.target.value)}
              />
            </label>
          ) : null}
        </AdminConfirmDialog>
      ) : null}
    </>
  );
}
