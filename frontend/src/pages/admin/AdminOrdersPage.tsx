import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router-dom';
import type { ManagementApiScope } from '../../api/admin';
import { AdminPageHeader } from '../../components/admin/AdminPageHeader';
import { OrderDirectory } from './orders/OrderDirectory';
import { OrderSupportQueue } from './OrderSupportQueue';
import { isSupportQueueKind } from './orderSupportKind';

/** Orders for the platform (admin) or the selected organization, plus the admin support queues. */
export function AdminOrdersPage({ apiScope = 'admin' }: { apiScope?: ManagementApiScope }) {
  const { t } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();
  const support = searchParams.get('support');
  const queue = apiScope === 'admin' && isSupportQueueKind(support) && !searchParams.has('orderId');
  return (
    <>
      <AdminPageHeader
        title={
          queue
            ? t('operations-dashboard:support')
            : apiScope === 'admin'
              ? t('shared:operationsOrdersSupport')
              : t('shared:operationsLayout_donHangVe')
        }
        actions={
          apiScope === 'admin' ? (
            queue ? (
              <Link className="admin-secondary-action" to="/admin/orders">
                {t('operations-dashboard:lookUpOrders')}
              </Link>
            ) : (
              <Link className="admin-secondary-action" to="/admin/orders?support=UNKNOWN_PAYMENT">
                {t('operations-dashboard:browseSupport')}
              </Link>
            )
          ) : undefined
        }
      />
      {queue ? (
        <OrderSupportQueue
          initialKind={support}
          onFilterChange={(kind) => {
            const next = new URLSearchParams(searchParams);
            next.set('support', kind);
            setSearchParams(next, { replace: true });
          }}
        />
      ) : (
        <OrderDirectory apiScope={apiScope} />
      )}
    </>
  );
}
