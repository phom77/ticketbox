import { Navigate, useSearchParams } from 'react-router-dom';
import { AdminOrderList } from './orders/AdminOrderList';
import { OrderSupportQueue } from './OrderSupportQueue';
import { isSupportQueueKind } from './orderSupportKind';

/** The platform order list, or the support cases queue when `?support=` is set. */
export function AdminOrdersPage() {
  const [searchParams, setSearchParams] = useSearchParams();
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
