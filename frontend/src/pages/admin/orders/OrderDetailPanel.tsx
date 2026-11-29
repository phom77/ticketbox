import { useEffect, useId, useRef, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { X } from 'lucide-react';
import type { ManagementApiScope } from '../../../api/admin';
import type { Order } from '../../../api/orders';
import { ModalPortal } from '../../../components/feedback/ModalPortal';
import { useOrganization } from '../../../features/organizations/OrganizationProvider';
import { OrderSupportSections } from '../OrderSupportSections';
import { StatusBadge } from './StatusBadge';
import { fmt, fmtDate, orderStatusVariant } from './orderFormat';
import './OrderDetailPanel.css';

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

/** One order in a side panel: summary, items, payment and refunds, tickets with status changes, delivery. */
export function OrderDetailPanel({
  order,
  scope,
  onClose,
}: {
  order: Order;
  scope: ManagementApiScope;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const organization = useOrganization();
  const canManageTickets = scope === 'admin' || !!organization?.selected?.grants.includes('EVENTS');
  const titleId = useId();
  const closeButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const previous = document.activeElement;
    closeButton.current?.focus();
    return () => {
      if (previous instanceof HTMLElement) previous.focus();
    };
  }, []);

  function handleKey(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Escape') onClose();
    if (event.key !== 'Tab') return;
    const controls = event.currentTarget.querySelectorAll<HTMLElement>(
      'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex="0"]',
    );
    const first = controls[0];
    const last = controls[controls.length - 1];
    const edge = event.shiftKey ? first : last;
    if (document.activeElement !== edge) return;
    event.preventDefault();
    (event.shiftKey ? last : first)?.focus();
  }

  return (
    <ModalPortal>
      <div className="admin-dialog-backdrop order-panel-backdrop" onClick={onClose}>
        <div
          className="admin-dialog order-panel"
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          onClick={(event) => event.stopPropagation()}
          onKeyDown={handleKey}
        >
          <header>
            <div>
              <span>{t('admin:adminOrdersPage_chiTietDonHang')}</span>
              <h2 id={titleId}>{order.concertTitle}</h2>
            </div>
            <button
              type="button"
              ref={closeButton}
              onClick={onClose}
              aria-label={t('admin:adminOrdersPage_dong')}
            >
              <X aria-hidden="true" size={18} />
            </button>
          </header>
          <div className="order-panel-body">
            <dl className="order-panel-facts">
              {order.referenceCode ? (
                <Fact label={t('admin:adminOrdersPage_maDon')}>{order.referenceCode}</Fact>
              ) : null}
              <Fact label={t('admin:adminOrdersPage_trangThai')}>
                <StatusBadge label={order.status} variant={orderStatusVariant(order.status)} />
              </Fact>
              <Fact label={t('admin:adminOrdersPage_tongTien')}>{fmt(order.totalAmount)}</Fact>
              <Fact label={t('admin:adminOrdersPage_ngayTao')}>{fmtDate(order.createdAt)}</Fact>
              <Fact label={t('admin:adminOrdersPage_hetHan')}>{fmtDate(order.expiresAt)}</Fact>
            </dl>
            <section aria-label={t('admin:adminOrdersPage_sanPham')}>
              <h3>{t('admin:adminOrdersPage_sanPham')}</h3>
              <div className="admin-table-wrap">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th scope="col">{t('admin:adminOrdersPage_loaiVe')}</th>
                      <th scope="col" className="is-numeric">
                        {t('admin:adminOrdersPage_soLuong')}
                      </th>
                      <th scope="col" className="is-numeric">
                        {t('admin:adminOrdersPage_donGia')}
                      </th>
                      <th scope="col" className="is-numeric">
                        {t('admin:adminOrdersPage_thanhTien')}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {order.items.map((item) => (
                      <tr key={item.id}>
                        <td>{item.ticketTypeName}</td>
                        <td className="is-numeric">{item.quantity}</td>
                        <td className="is-numeric">{fmt(item.unitPrice)}</td>
                        <td className="is-numeric">{fmt(item.subtotal)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
            <OrderSupportSections
              orderId={order.id}
              scope={scope}
              canManageTickets={canManageTickets}
            />
          </div>
        </div>
      </div>
    </ModalPortal>
  );
}
