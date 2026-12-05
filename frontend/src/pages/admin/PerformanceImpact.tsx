import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import type { DisruptionImpactPage } from '../../api/eventDisruptions';
import {
  getPerformanceDisruptionImpact,
  type PerformanceDisruption,
} from '../../api/performanceOperations';
import { Badge, Button, Card, DataTable, EmptyState } from '../../components/ui';
import { formatMoney, numberFormatter } from '../../data/formatters';
import { namespace } from './performanceOperationsShared';
import './adminLiveOps.css';

const number = numberFormatter();

/** Orders a reschedule or cancellation would touch, from the Ticketing impact preview. */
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
    <Card
      title={t('performances:orderImpact')}
      description={t('performance-operations:impactHelp')}
      action={current ? <Badge tone="info">{number.format(current.totalElements)}</Badge> : null}
      padding="none"
    >
      {error ? (
        <div role="alert">
          <EmptyState
            title={error}
            action={
              <Button size="sm" onClick={() => setNext((value) => value + 1)}>
                {t('performances:refresh')}
              </Button>
            }
          />
        </div>
      ) : (
        <DataTable
          caption={t('performances:orderImpact')}
          loading={!current}
          rows={current?.content ?? []}
          rowKey={(order) => order.orderId}
          empty={<p>{t('performance-operations:noOrders')}</p>}
          pagination={
            current && current.totalPages > 1
              ? {
                  page,
                  size: current.size,
                  total: current.totalElements,
                  onPageChange: setPage,
                }
              : undefined
          }
          columns={[
            {
              key: 'order',
              header: t('performance-operations:order'),
              cell: (order) => (
                <span className="lo-order">
                  <Link to={`/admin/orders/${encodeURIComponent(order.orderId)}`}>
                    {order.referenceCode ?? t('admin:adminOrdersPage_openOrder')}
                  </Link>
                  <small>
                    {t(`order_${order.status}`, {
                      defaultValue: t('performance-operations:unknown'),
                    })}
                  </small>
                </span>
              ),
            },
            {
              key: 'payment',
              header: t('performance-operations:payment'),
              cell: (order) => (
                <span className="lo-order">
                  {t(`payment_${order.paymentState}`, {
                    defaultValue: t('performance-operations:unknown'),
                  })}
                  {order.casePrepared && <small>{t('performance-operations:casePrepared')}</small>}
                </span>
              ),
            },
            {
              key: 'amount',
              header: t('performance-operations:amount'),
              numeric: true,
              cell: (order) => formatMoney(order.amount),
            },
          ]}
        />
      )}
    </Card>
  );
}
