import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronLeft, ChevronRight, Eye, Receipt, RefreshCw, Search } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import {
  getAdminOrders,
  searchAdminOrders,
  type ManagementApiScope,
  type OrderSupportLookup,
  type OrderSupportPage,
} from '../../../api/admin';
import { ApiClientError, isRequestCanceled } from '../../../api/client';
import type { Order, OrderStatus } from '../../../api/orders';
import { WorkspaceSelect } from '../../../components/WorkspaceSelect';
import { EventPerformancePicker } from '../../../components/admin/EventPerformancePicker';
import { formatLanguage } from '../../../i18n';
import { OrderDetailPanel } from './OrderDetailPanel';
import { StatusBadge } from './StatusBadge';
import { fmt, fmtDate, orderStatusVariant } from './orderFormat';

type OrderLookupField = Exclude<OrderSupportLookup['field'], 'orderId'>;
const lookupFields: Array<{ value: OrderLookupField; label: string }> = [
  { value: 'referenceCode', label: 'admin:adminOrdersPage_maDonHang' },
  { value: 'buyerEmail', label: 'admin:adminOrdersPage_emailNguoiMua' },
  { value: 'transactionRef', label: 'admin:adminOrdersPage_maGiaoDich' },
];
const statuses: OrderStatus[] = [
  'AWAITING_PAYMENT',
  'PAID',
  'EXPIRED',
  'CANCELLED',
  'PAYMENT_FAILED',
  'REFUNDED',
];

/** Orders of the platform or of the selected organization: filter by performance, look up, open detail. */
export function OrderDirectory({ apiScope }: { apiScope: ManagementApiScope }) {
  const { t } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialOrderId = apiScope === 'admin' ? searchParams.get('orderId')?.trim() : undefined;
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [statusFilter, setStatusFilter] = useState<OrderStatus | ''>('');
  const [concertFilter, setConcertFilter] = useState(() => searchParams.get('concertId') ?? '');
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [lookupField, setLookupField] = useState<OrderLookupField>('referenceCode');
  const [lookupValue, setLookupValue] = useState('');
  const [lookup, setLookup] = useState<OrderSupportLookup | null>(() =>
    initialOrderId ? { field: 'orderId', value: initialOrderId } : null,
  );
  const [page, setPage] = useState(0);
  const [supportPage, setSupportPage] = useState<OrderSupportPage | null>(null);
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    setOrders([]);
    const concertId = concertFilter || undefined;
    async function load() {
      try {
        if (lookup) {
          const result = await searchAdminOrders(
            lookup,
            { concertId, page, size: 20 },
            apiScope,
            controller.signal,
          );
          if (controller.signal.aborted) return;
          setOrders(result.content);
          setSupportPage(result);
        } else {
          const result = await getAdminOrders(
            { concertId, status: statusFilter || undefined },
            apiScope,
            controller.signal,
          );
          if (!controller.signal.aborted) setOrders(result);
        }
      } catch (failure) {
        if (!controller.signal.aborted && !isRequestCanceled(failure)) {
          setError(loadMessage(failure));
          setSupportPage(null);
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    function loadMessage(failure: unknown) {
      if (failure instanceof ApiClientError && failure.status === 403)
        return t('admin:adminOrdersPage_banKhongConQuyenXemDonHang');
      if (!lookup) return t('admin:adminOrdersPage_khongTheTaiDanhSachDonHang');
      if (failure instanceof ApiClientError && failure.status === 400)
        return t('admin:adminOrdersPage_hayKiemTraRoiTraCuuLai', {
          arg1: t(
            lookupFields.find((field) => field.value === lookup.field)?.label ?? '',
          ).toLowerCase(),
        });
      return t('admin:adminOrdersPage_traCuuDonHangTamThoiKhong');
    }
    void load();
    return () => controller.abort();
  }, [apiScope, concertFilter, lookup, page, refresh, statusFilter, t]);

  function clearOrderLink() {
    if (!searchParams.has('orderId')) return;
    const next = new URLSearchParams(searchParams);
    next.delete('orderId');
    setSearchParams(next, { replace: true });
  }

  function submitLookup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = lookupValue.trim();
    if (!value) return;
    clearOrderLink();
    setPage(0);
    setSupportPage(null);
    setLookup({ field: lookupField, value });
  }

  function clearLookup() {
    clearOrderLink();
    setLookupValue('');
    setLookup(null);
    setSupportPage(null);
    setPage(0);
  }

  const stats = useMemo(() => {
    const paid = orders.filter((order) => order.status === 'PAID');
    return {
      total: orders.length,
      paid: paid.length,
      revenue: paid.reduce((sum, order) => sum + order.totalAmount, 0),
    };
  }, [orders]);
  const fieldLabel = t(lookupFields.find((field) => field.value === lookupField)!.label);

  return (
    <>
      <form
        className="ops-toolbar"
        role="search"
        aria-label={t('admin:adminOrdersPage_traCuuDonHang')}
        onSubmit={submitLookup}
      >
        <div className="ops-field ops-field-select">
          <WorkspaceSelect
            label={t('admin:adminOrdersPage_timTheo')}
            value={lookupField}
            onChange={(value) => {
              setLookupField(value as OrderLookupField);
              setLookupValue('');
            }}
            options={lookupFields.map(({ value, label }) => ({ value, label: t(label) }))}
          />
        </div>
        <div className="ops-field ops-field-grow">
          <label className="ops-search">
            <Search aria-hidden="true" size={16} />
            <input
              type={lookupField === 'buyerEmail' ? 'email' : 'text'}
              autoComplete="off"
              aria-label={fieldLabel}
              placeholder={fieldLabel}
              value={lookupValue}
              onChange={(event) => setLookupValue(event.target.value)}
            />
          </label>
        </div>
        <button
          className="admin-primary-action ops-compact"
          type="submit"
          disabled={!lookupValue.trim()}
        >
          {t('admin:adminOrdersPage_traCuu')}
        </button>
        {lookup ? (
          <button
            className="admin-secondary-action ops-compact"
            type="button"
            onClick={clearLookup}
          >
            {t('admin:adminOrdersPage_xoaTraCuu')}
          </button>
        ) : null}
      </form>

      <div className="ops-toolbar">
        <EventPerformancePicker
          scope={apiScope}
          value={concertFilter}
          onChange={(value) => {
            setConcertFilter(value);
            setSupportPage(null);
            setPage(0);
          }}
        />
        {!lookup ? (
          <div className="ops-field ops-field-select">
            <WorkspaceSelect
              label={t('admin:adminOrdersPage_trangThaiDonHang')}
              value={statusFilter}
              onChange={(value) => setStatusFilter(value as OrderStatus | '')}
              options={[
                { value: '', label: t('admin:adminOrdersPage_tatCaTrangThai') },
                ...statuses.map((value) => ({ value, label: t(`status_${value}`) })),
              ]}
            />
          </div>
        ) : null}
        <button
          type="button"
          className="admin-secondary-action ops-compact"
          onClick={() => setRefresh((value) => value + 1)}
          disabled={loading}
        >
          <RefreshCw size={14} className={loading ? 'spin' : ''} aria-hidden="true" />
          {loading ? t('admin:adminOrdersPage_dangTai') : t('admin:adminOrdersPage_lamMoi')}
        </button>
      </div>

      {!lookup && !loading && !error ? (
        <div className="admin-inline-stats admin-order-stats">
          <div>
            <span>{t('admin:adminOrdersPage_tongDon')}</span>
            <strong>{stats.total}</strong>
          </div>
          <div>
            <span>{t('admin:adminOrdersPage_daThanhToan')}</span>
            <strong>{stats.paid}</strong>
          </div>
          <div>
            <span>{t('revenue')}</span>
            <strong>{fmt(stats.revenue)}</strong>
          </div>
        </div>
      ) : null}

      {error ? (
        <p className="admin-notice error" role="alert">
          {error}{' '}
          <button
            type="button"
            className="admin-secondary-action ops-compact"
            onClick={() => setRefresh((value) => value + 1)}
          >
            {t('admin:orderSupportSections_thuLai')}
          </button>
        </p>
      ) : null}
      {loading ? <p role="status">{t('admin:adminOrdersPage_dangTai')}</p> : null}

      {!loading && !error && orders.length === 0 ? (
        <section className="ops-empty">
          <Receipt size={28} aria-hidden="true" />
          <h2>
            {lookup
              ? t('admin:adminOrdersPage_khongTimThayDonHangPhuHop')
              : t('admin:adminOrdersPage_khongCoDonHangNao')}
          </h2>
        </section>
      ) : null}

      {orders.length > 0 ? (
        <div className="admin-data-panel" aria-busy={loading}>
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>{t('orderId')}</th>
                  <th>{t('event')}</th>
                  <th>{t('admin:adminOrdersPage_trangThai')}</th>
                  <th>{t('admin:adminOrdersPage_tongTien')}</th>
                  <th>{t('admin:adminOrdersPage_ngayTao')}</th>
                  <th>
                    <span className="sr-only">{t('admin:adminOrdersPage_thaoTac')}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {orders.map((order) => (
                  <tr key={order.id}>
                    <td>{order.referenceCode ?? '—'}</td>
                    <td>{order.concertTitle}</td>
                    <td>
                      <StatusBadge
                        label={order.status}
                        variant={orderStatusVariant(order.status)}
                      />
                    </td>
                    <td>{fmt(order.totalAmount)}</td>
                    <td>{fmtDate(order.createdAt)}</td>
                    <td>
                      <button
                        type="button"
                        className="admin-secondary-action ops-compact"
                        onClick={() => setSelectedOrder(order)}
                      >
                        <Eye size={14} aria-hidden="true" />
                        {t('admin:adminOrdersPage_chiTiet')}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      {supportPage && supportPage.totalElements > 0 ? (
        <div className="admin-pagination admin-order-support-pagination">
          <span role="status">
            {t('orderPageNumber', {
              orders: supportPage.totalElements.toLocaleString(formatLanguage()),
              page: supportPage.page + 1,
              total: supportPage.totalPages,
            })}
          </span>
          {supportPage.totalPages > 1 ? (
            <div>
              <button
                type="button"
                aria-label={t('admin:adminOrdersPage_trangTruoc')}
                aria-disabled={loading || supportPage.page === 0}
                onClick={() => {
                  if (!loading && supportPage.page > 0) setPage(supportPage.page - 1);
                }}
              >
                <ChevronLeft aria-hidden="true" size={17} />
              </button>
              <button
                type="button"
                aria-label={t('pageNext')}
                aria-disabled={loading || supportPage.page + 1 >= supportPage.totalPages}
                onClick={() => {
                  if (!loading && supportPage.page + 1 < supportPage.totalPages)
                    setPage(supportPage.page + 1);
                }}
              >
                <ChevronRight aria-hidden="true" size={17} />
              </button>
            </div>
          ) : null}
        </div>
      ) : null}

      {selectedOrder ? (
        <OrderDetailPanel
          key={selectedOrder.id}
          order={selectedOrder}
          scope={apiScope}
          onClose={() => setSelectedOrder(null)}
        />
      ) : null}
    </>
  );
}
