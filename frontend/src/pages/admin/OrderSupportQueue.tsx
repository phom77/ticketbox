import { useToast } from '../../components/feedback/toast-context';
import { dateFormatter } from '../../data/formatters';
import { translate } from '../../i18n';
import { useTranslation } from 'react-i18next';
import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { ApiClientError } from '../../api/client';
import {
  getSupportQueue,
  retrySupportItem,
  type SupportQueueItem,
  type SupportQueueKind,
  type SupportQueuePage,
} from '../../api/supportQueue';
import { supportQueueLabels } from './orderSupportKind';
import './OrderSupportQueue.css';

const states: Record<string, string> = {
  get UNKNOWN() {
    return translate('admin:orderSupportQueue_chuaXacDinh');
  },
  get REVIEW_REQUIRED() {
    return translate('admin:orderSupportQueue_canKiemTra');
  },
  get SETTLEMENT_PENDING() {
    return translate('admin:orderSupportQueue_dangXuLyDonDaThanhToan');
  },
  get SUCCEEDED() {
    return translate('admin:orderSupportQueue_daXacNhanThanhToan');
  },
  get RECONCILIATION_REQUIRED() {
    return translate('admin:orderSupportQueue_choDoiSoatKhoanThu');
  },
  get FAILED() {
    return translate('admin:orderSupportQueue_guiThatBai');
  },
  get SKIPPED() {
    return translate('admin:orderSupportQueue_daBoQua');
  },
};

const dateTime = dateFormatter({
  dateStyle: 'short',
  timeStyle: 'short',
  timeZone: 'Asia/Ho_Chi_Minh',
});

function retryLabel(kind: SupportQueueKind) {
  if (kind === 'UNKNOWN_PAYMENT') return translate('admin:orderSupportQueue_kiemTraLaiGiaoDich');
  if (kind === 'FAILED_EMAIL') return translate('admin:orderSupportQueue_guiLaiEmail');
  return null;
}

/** Waiting counts of the four queues, shown on their tabs. */
function useSupportCounts(revision: number) {
  const [counts, setCounts] = useState<Partial<Record<SupportQueueKind, number>>>({});
  useEffect(() => {
    const controller = new AbortController();
    for (const kind of Object.keys(supportQueueLabels) as SupportQueueKind[]) {
      getSupportQueue(kind, 0, controller.signal)
        .then((page) => {
          if (!controller.signal.aborted)
            setCounts((current) => ({ ...current, [kind]: page.totalElements }));
        })
        .catch(() => undefined);
    }
    return () => controller.abort();
  }, [revision]);
  return counts;
}

export function OrderSupportQueue({
  initialKind = 'UNKNOWN_PAYMENT',
  onFilterChange,
  onRetryAccepted,
}: {
  initialKind?: SupportQueueKind;
  onFilterChange?: (kind: SupportQueueKind) => void;
  onRetryAccepted?: (kind: SupportQueueKind) => void;
} = {}) {
  useTranslation();
  const toast = useToast();
  const [kind, setKind] = useState<SupportQueueKind>(initialKind);
  const [page, setPage] = useState(0);
  const [revision, setRevision] = useState(0);
  const counts = useSupportCounts(revision);
  const [result, setResult] = useState<SupportQueuePage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [pending, setPending] = useState<string | null>(null);
  const actionIds = useRef(new Map<string, string>());
  const inFlight = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const category = useRef(kind);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    void getSupportQueue(kind, page, controller.signal)
      .then((data) => {
        if (controller.signal.aborted || category.current !== kind) return;
        const lastPage = Math.max(0, data.totalPages - 1);
        if (page > lastPage) {
          setPage(lastPage);
          return;
        }
        setResult(data);
        setLoading(false);
      })
      .catch((failure: unknown) => {
        if (controller.signal.aborted || category.current !== kind) return;
        setError(
          failure instanceof ApiClientError && failure.status === 403
            ? translate('admin:orderSupportQueue_banKhongCoQuyenXemDanhSach')
            : translate('admin:orderSupportQueue_khongTheTaiDanhSachVuiLong'),
        );
        setLoading(false);
      });
    return () => controller.abort();
  }, [kind, page, revision]);

  function selectCategory(next: SupportQueueKind) {
    category.current = next;
    setResult(null);
    setLoading(true);
    setError('');
    setPage(0);
    setKind(next);
    onFilterChange?.(next);
  }

  function changePage(next: number) {
    if (loading || !result || next < 0 || next >= result.totalPages) return;
    setLoading(true);
    setError('');
    setPage(next);
  }

  async function retryItem(item: SupportQueueItem, button: HTMLButtonElement) {
    if (
      inFlight.current ||
      !item.retryable ||
      (kind !== 'UNKNOWN_PAYMENT' && kind !== 'FAILED_EMAIL')
    )
      return;
    const identity = `${kind}:${item.sourceId}`;
    inFlight.current = true;
    setPending(identity);
    try {
      const actionId = actionIds.current.get(identity) ?? crypto.randomUUID();
      actionIds.current.set(identity, actionId);
      await retrySupportItem(kind, item, actionId);
      actionIds.current.delete(identity);
      toast.success(translate('admin:orderSupportQueue_daTiepNhanYeuCau'));
      onRetryAccepted?.(kind);
      if (category.current === kind) {
        if (button === document.activeElement) heading.current?.focus();
        setRevision((value) => value + 1);
      }
    } catch (failure) {
      const message =
        failure instanceof ApiClientError && failure.status === 403
          ? translate('admin:orderSupportQueue_banKhongCoQuyenThucHienThao')
          : translate('admin:orderSupportQueue_chuaTheXacNhanThaoTacHay');
      toast.error(message);
    } finally {
      inFlight.current = false;
      setPending(null);
    }
  }

  const label = retryLabel(kind);

  return (
    <section
      className="admin-data-panel order-support-queue"
      aria-labelledby="order-support-queue-title"
    >
      <header className="order-support-queue-header">
        <h2 id="order-support-queue-title" ref={heading} tabIndex={-1}>
          {translate('admin:orderSupportQueue_viecCanXuLy')}
        </h2>
        <div
          className="ops-segmented"
          role="group"
          aria-label={translate('admin:orderSupportQueue_loaiNgoaiLe')}
        >
          {(Object.keys(supportQueueLabels) as SupportQueueKind[]).map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={kind === value}
              onClick={() => selectCategory(value)}
            >
              {supportQueueLabels[value]}
              {counts[value] !== undefined ? ` (${counts[value]})` : ''}
            </button>
          ))}
        </div>
      </header>
      {loading && (
        <p className="order-support-queue-message" role="status">
          {translate('admin:orderSupportQueue_dangTaiDanhSach')}
        </p>
      )}
      {error && (
        <div className="order-support-queue-error">
          <p role="alert">{error}</p>
          <button
            type="button"
            className="admin-secondary-action"
            onClick={() => {
              heading.current?.focus();
              setRevision((value) => value + 1);
            }}
          >
            {translate('admin:orderSupportQueue_taiLaiDanhSach')}
          </button>
        </div>
      )}
      {!loading &&
        !error &&
        result &&
        (result.content.length ? (
          <ul className="order-support-queue-list">
            {result.content.map((item) => (
              <li key={item.sourceId}>
                <div>
                  <Link to={`/admin/orders?${new URLSearchParams({ orderId: item.orderId })}`}>
                    {item.referenceCode ?? translate('admin:adminOrdersPage_openOrder')}
                  </Link>
                  <p>
                    {states[item.state] ?? item.state} ·{' '}
                    <time dateTime={item.updatedAt}>
                      {dateTime.format(new Date(item.updatedAt))}
                    </time>
                  </p>
                </div>
                {label && item.retryable && (
                  <button
                    type="button"
                    className="admin-secondary-action"
                    aria-disabled={pending !== null}
                    onClick={(event) => void retryItem(item, event.currentTarget)}
                  >
                    {pending === `${kind}:${item.sourceId}`
                      ? translate('admin:orderSupportQueue_dangGuiYeuCau')
                      : label}
                  </button>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="order-support-queue-message">
            {translate('admin:orderSupportQueue_khongCoTruongHopCanXuLy')}
          </p>
        ))}
      {result && result.totalPages > 1 && !error && (
        <div className="admin-pagination order-support-queue-pagination">
          <span>{translate('pageNumber', { page: page + 1, total: result.totalPages })}</span>
          <div>
            <button
              type="button"
              aria-label={translate('admin:orderSupportQueue_trangTruoc')}
              aria-disabled={loading || page === 0}
              onClick={() => changePage(page - 1)}
            >
              <ChevronLeft size={16} aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label={translate('pageNext')}
              aria-disabled={loading || page + 1 >= result.totalPages}
              onClick={() => changePage(page + 1)}
            >
              <ChevronRight size={16} aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
