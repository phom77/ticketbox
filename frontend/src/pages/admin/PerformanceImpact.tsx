import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import type { DisruptionImpactPage } from '../../api/eventDisruptions';
import {
  getPerformanceDisruptionImpact,
  type PerformanceDisruption,
} from '../../api/performanceOperations';
import { currency, numberFormatter } from '../../data/formatters';
import { namespace } from './performanceOperationsShared';

const number = numberFormatter();

export function PerformanceImpact({
  id,
  revision,
  state,
  onAvailability,
}: {
  id: string;
  revision: number;
  state?: PerformanceDisruption['state'];
  onAvailability: (ready: boolean) => void;
}) {
  const { t } = useTranslation(namespace);
  const [page, setPage] = useState(0);
  const [next, setNext] = useState(0);
  const [impact, setImpact] = useState<DisruptionImpactPage>();
  const [error, setError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    void getPerformanceDisruptionImpact(id, page, controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) {
          setImpact(result);
          onAvailability(true);
          setError('');
          if (page > 0 && page >= result.totalPages) setPage(0);
        }
      })
      .catch((failure: unknown) => {
        if (!controller.signal.aborted) {
          onAvailability(false);
          setError(
            failure instanceof Error ? failure.message : t('performance-operations:impactFailed'),
          );
        }
      });
    return () => controller.abort();
  }, [id, next, onAvailability, page, revision, state, t]);

  const current = impact?.page === page ? impact : undefined;
  return (
    <section
      className="performance-ops-panel performance-ops-impact"
      aria-labelledby="performance-impact-title"
    >
      <div className="performance-ops-section-title">
        <h2 id="performance-impact-title">{t('performances:orderImpact')}</h2>
        {current && (
          <span className="performance-ops-status">{number.format(current.totalElements)}</span>
        )}
      </div>
      <p className="performance-ops-muted">{t('performance-operations:impactHelp')}</p>
      {error && (
        <div role="alert">
          {error}{' '}
          <button
            className="button button-secondary"
            type="button"
            onClick={() => setNext((value) => value + 1)}
          >
            {t('performances:refresh')}
          </button>
        </div>
      )}
      {!error && !current && <p role="status">{t('performance-operations:loadingImpact')}</p>}
      {!error && current && !current.content.length && (
        <p>{t('performance-operations:noOrders')}</p>
      )}
      {!error && current && !!current.content.length && (
        <table className="performance-ops-table">
          <thead>
            <tr>
              <th scope="col">{t('performance-operations:order')}</th>
              <th scope="col">{t('performance-operations:payment')}</th>
              <th scope="col">{t('performance-operations:amount')}</th>
            </tr>
          </thead>
          <tbody>
            {current.content.map((order) => (
              <tr key={order.orderId}>
                <th scope="row">
                  <Link to={'/admin/orders?' + new URLSearchParams({ orderId: order.orderId })}>
                    {order.referenceCode ?? t('admin:adminOrdersPage_openOrder')}
                  </Link>
                  <small>
                    {t(`order_${order.status}`, {
                      defaultValue: t('performance-operations:unknown'),
                    })}
                  </small>
                </th>
                <td data-column={t('performance-operations:payment')}>
                  {t(`payment_${order.paymentState}`, {
                    defaultValue: t('performance-operations:unknown'),
                  })}
                  {order.casePrepared && <small>{t('performance-operations:casePrepared')}</small>}
                </td>
                <td data-column={t('performance-operations:amount')}>
                  {currency.format(order.amount)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {!error && current && current.totalPages > 1 && (
        <nav className="performance-ops-pagination" aria-label={t('performances:orderImpact')}>
          <button
            type="button"
            className="button button-secondary"
            disabled={page === 0}
            onClick={() => setPage(page - 1)}
          >
            {t('performances:previous')}
          </button>
          <p>
            {t('performance-operations:page', { current: page + 1, total: current.totalPages })}
          </p>
          <button
            type="button"
            className="button button-secondary"
            disabled={page + 1 === current.totalPages}
            onClick={() => setPage(page + 1)}
          >
            {t('performances:next')}
          </button>
        </nav>
      )}
    </section>
  );
}
