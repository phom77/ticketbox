import { useTranslation } from 'react-i18next';
import { Navigate, useSearchParams } from 'react-router-dom';
import type { ManagementApiScope } from '../../api/admin';
import { AdminPageHeader } from '../../components/admin/AdminPageHeader';
import { AdminOrderList } from './orders/AdminOrderList';
import { OrderDirectory } from './orders/OrderDirectory';
import { OrderSupportQueue } from './OrderSupportQueue';
import { isSupportQueueKind } from './orderSupportKind';

/**
 * Admin: the platform order list, or the support cases queue when `?support=` is set.
 * Organizer: the selected organization's orders with the side-panel detail.
 */
export function AdminOrdersPage({ apiScope = 'admin' }: { apiScope?: ManagementApiScope }) {
  const { t } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();
  if (apiScope === 'organizer') {
    return (
      <>
        <AdminPageHeader title={t('shared:operationsLayout_donHangVe')} />
        <OrderDirectory apiScope="organizer" />
      </>
    );
  }
  const legacyOrder = searchParams.get('orderId')?.trim();
  if (legacyOrder)
    return <Navigate to={`/admin/orders/${encodeURIComponent(legacyOrder)}`} replace />;
  const support = searchParams.get('support');
  if (isSupportQueueKind(support)) {
    return (
      <OrderSupportQueue
        initialKind={support}
        onFilterChange={(kind) => {
          const next = new URLSearchParams(searchParams);
          next.set('support', kind);
          setSearchParams(next, { replace: true });
        }}
      />
    );
  }
  return <AdminOrderList />;
}
