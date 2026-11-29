import { useMemo, useState } from 'react';
import { Pencil } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { getOperationsEvent, getOperationsReviews } from '../../api/operations';
import { getAdminOrders } from '../../api/management/orders';
import type { Order } from '../../api/orders';
import { getAdminSalesSummary, getAdminSalesTrend, type SalesSummary } from '../../api/sales';
import { AdminPageHeader } from '../../components/admin/AdminPageHeader';
import { AdminSection } from '../../components/admin/AdminSection';
import { DataTable } from '../../components/admin/DataTable';
import { DescriptionList } from '../../components/admin/DescriptionList';
import { KpiTile } from '../../components/admin/KpiTile';
import { LifecycleBadge, SalesBadge, StatusBadge } from '../../components/admin/StatusBadge';
import { formatAdminDateTime } from '../../features/format/adminDateTime';
import { bucketPoints, integer } from '../../features/reporting/salesFormat';
import { presetRange } from '../../features/reporting/salesPeriod';
import { TrendChart } from '../../features/reporting/TrendChart';
import { vndDisplay } from '../../features/reporting/useDisplayMoney';
import { AdminResourceState } from './AdminResourceState';
import { useAdminResource } from './useAdminResource';
import { useOrganizationNames } from './useOrganizationNames';
import './adminEvents.css';

const tabs = ['overview', 'sales', 'orders', 'reviews'] as const;
type Tab = (typeof tabs)[number];

export function AdminEventWorkspacePage() {
  const { eventId } = useParams();
  return eventId ? <EventWorkspace key={eventId} id={eventId} /> : null;
}

function EventWorkspace({ id }: { id: string }) {
  const { t } = useTranslation('admin-events');
  const [params, setParams] = useSearchParams();
  const requested = params.get('tab');
  const tab: Tab = tabs.find((value) => value === requested) ?? 'overview';
  const organizations = useOrganizationNames();
  const [event, retry] = useAdminResource((signal) => getOperationsEvent(id, signal), id);

  return (
    <>
      <Link className="performance-flow-back" to="/admin/events">
        {t('admin-events:events_title')}
      </Link>
      <AdminResourceState resource={event} retry={retry}>
        {(data) => {
          const owner = data.organizationId
            ? (organizations.get(data.organizationId) ??
              t('admin-events:events_unknownOrganization'))
            : t('admin-events:event_noOwner');
          const performanceId = params.get('show') ?? data.performances[0]?.id;
          const edit =
            data.organizationId &&
            '/organizer/events/' +
              encodeURIComponent(data.id) +
              '?' +
              new URLSearchParams({
                organization: data.organizationId,
                ...(performanceId ? { show: performanceId } : {}),
              });
          const report =
            '/admin/reports?' +
            new URLSearchParams({
              returnTo: `/admin/events/${data.id}`,
              eventId: data.id,
              ...(performanceId ? { performanceId } : {}),
            });
          return (
            <>
              <AdminPageHeader
                title={data.title}
                description={t('admin-events:event_owner', { organization: owner })}
                actions={
                  <>
                    {edit && (
                      <Link className="admin-primary-action" to={edit}>
                        <Pencil aria-hidden size={17} />
                        {t('admin-events:event_edit')}
                      </Link>
                    )}
                    <Link className="admin-secondary-action" to={report}>
                      {t('admin-events:event_report')}
                    </Link>
                  </>
                }
              />
              <p className="admin-badge-row admin-event-badges">
                <LifecycleBadge status={data.lifecycle} />
                <SalesBadge status={data.sales} />
              </p>
              {!data.organizationId && (
                <p className="admin-event-note" role="note">
                  {t('admin-events:event_noOwnerNote')}
                </p>
              )}
              <div
                className="ops-segmented admin-tabs"
                role="tablist"
                aria-label={t('admin-events:event_tabs')}
              >
                {tabs.map((value) => (
                  <button
                    key={value}
                    type="button"
                    role="tab"
                    aria-selected={tab === value}
                    onClick={() => {
                      const next = new URLSearchParams(params);
                      if (value === 'overview') next.delete('tab');
                      else next.set('tab', value);
                      setParams(next, { replace: true });
                    }}
                  >
                    {t(`event_tab_${value}`)}
                  </button>
                ))}
              </div>
              {tab === 'overview' && (
                <Overview event={data} owner={owner} hasOwner={Boolean(data.organizationId)} />
              )}
              {tab === 'sales' && <EventSales eventId={data.id} />}
              {tab === 'orders' && <EventOrders event={data} />}
              {tab === 'reviews' && <EventReviews eventId={data.id} />}
            </>
          );
        }}
      </AdminResourceState>
    </>
  );
}

type EventDetail = Awaited<ReturnType<typeof getOperationsEvent>>;

function Overview({
  event,
  owner,
  hasOwner,
}: {
  event: EventDetail;
  owner: string;
  hasOwner: boolean;
}) {
  const { t } = useTranslation('admin-events');
  return (
    <>
      <AdminSection title={t('admin-events:event_details')}>
        <DescriptionList
          items={[
            {
              label: t('admin-events:event_owner_label'),
              value: hasOwner ? owner : t('admin-events:event_noOwner'),
            },
            {
              label: t('admin-events:col_status'),
              value: (
                <span className="admin-badge-row">
                  <LifecycleBadge status={event.lifecycle} />
                  <SalesBadge status={event.sales} />
                </span>
              ),
            },
            {
              label: t('admin-events:events_colNext'),
              value: formatAdminDateTime(event.nextStartsAt),
            },
            {
              label: t('admin-events:event_performances'),
              value: integer.format(event.performances.length),
            },
            { label: t('admin-events:event_description'), value: event.description },
          ]}
        />
      </AdminSection>
      <AdminSection title={t('admin-events:event_performances')}>
        <DataTable
          caption={t('admin-events:event_performances')}
          rows={event.performances}
          rowKey={(row) => row.id}
          getRowHref={(row) =>
            '/admin/performance-operations?' + new URLSearchParams({ performance: row.id })
          }
          empty={<p>{t('admin-events:event_noPerformances')}</p>}
          columns={[
            {
              key: 'start',
              header: t('admin-events:col_start'),
              cell: (row) => formatAdminDateTime(row.startsAt),
            },
            {
              key: 'venue',
              header: t('admin-events:col_venue'),
              cell: (row) => [row.venueName, row.spaceName].filter(Boolean).join(' · ') || '—',
            },
            {
              key: 'status',
              header: t('admin-events:col_status'),
              cell: (row) => (
                <span className="admin-badge-row">
                  <LifecycleBadge status={row.lifecycle} />
                  <SalesBadge status={row.sales} />
                </span>
              ),
            },
            {
              key: 'window',
              header: t('admin-events:event_saleWindow'),
              cell: (row) =>
                row.saleStartAt
                  ? `${formatAdminDateTime(row.saleStartAt)} – ${formatAdminDateTime(row.saleEndAt)}`
                  : '—',
            },
          ]}
        />
      </AdminSection>
    </>
  );
}

const salesPeriods = ['last7', 'last30'] as const;

function EventSales({ eventId }: { eventId: string }) {
  const { t } = useTranslation('admin-events');
  const [period, setPeriod] = useState<(typeof salesPeriods)[number]>('last30');
  const range = useMemo(() => presetRange(period), [period]);
  const key = eventId + period;
  const [summary, retrySummary] = useAdminResource(
    (signal) => getAdminSalesSummary({ ...range, eventId }, signal),
    key + 's',
  );
  const [trend, retryTrend] = useAdminResource(
    (signal) => getAdminSalesTrend({ ...range, eventId }, 'day', signal),
    key + 't',
  );
  return (
    <AdminSection
      title={t('admin-events:event_salesTitle')}
      actions={
        <div className="ops-segmented" role="group" aria-label={t('admin-events:dashboard_period')}>
          {salesPeriods.map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={period === value}
              onClick={() => setPeriod(value)}
            >
              {t(`period_${value}`)}
            </button>
          ))}
        </div>
      }
    >
      <AdminResourceState resource={summary} retry={retrySummary}>
        {(data: SalesSummary) => (
          <div className="admin-dash-kpis">
            <KpiTile
              label={t('admin-events:dashboard_netSales')}
              value={vndDisplay.format(data.netSales ?? 0)}
            />
            <KpiTile
              label={t('admin-events:dashboard_tickets')}
              value={integer.format(data.netTickets)}
            />
            <KpiTile
              label={t('admin-events:dashboard_orders')}
              value={integer.format(data.orders)}
            />
            <KpiTile
              label={t('admin-events:dashboard_refunds')}
              value={vndDisplay.format(data.refunds ?? 0)}
            />
          </div>
        )}
      </AdminResourceState>
      <AdminResourceState resource={trend} retry={retryTrend}>
        {(data) =>
          data.buckets.length === 0 ? (
            <p className="adm-muted">{t('admin-events:dashboard_trendEmpty')}</p>
          ) : (
            <TrendChart
              points={bucketPoints(data.buckets, data.groupBy)}
              money={{
                convert: vndDisplay.convert,
                format: vndDisplay.formatConverted,
                unit: vndDisplay.currency,
              }}
            />
          )
        }
      </AdminResourceState>
    </AdminSection>
  );
}

function EventOrders({ event }: { event: EventDetail }) {
  const { t } = useTranslation('admin-events');
  const [orders, retry] = useAdminResource(async (signal) => {
    const ids = event.performances.slice(0, 20).map((row) => row.id);
    const pages = await Promise.all(
      ids.map((concertId) => getAdminOrders({ concertId }, 'admin', signal)),
    );
    const unique = new Map<string, Order>();
    for (const order of pages.flat()) unique.set(order.id, order);
    return [...unique.values()].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  }, event.id);
  return (
    <AdminSection title={t('admin-events:event_tab_orders')}>
      <AdminResourceState resource={orders} retry={retry}>
        {(rows) => (
          <DataTable
            caption={t('admin-events:event_tab_orders')}
            rows={rows}
            rowKey={(row) => row.id}
            getRowHref={(row) => `/admin/orders/${encodeURIComponent(row.id)}`}
            empty={<p>{t('admin-events:event_ordersEmpty')}</p>}
            columns={[
              {
                key: 'ref',
                header: t('admin-events:orders_reference'),
                cell: (row) => row.referenceCode ?? row.id.slice(0, 8),
              },
              {
                key: 'date',
                header: t('admin-events:orders_placed'),
                cell: (row) => formatAdminDateTime(row.createdAt),
              },
              {
                key: 'status',
                header: t('admin-events:col_status'),
                cell: (row) => (
                  <StatusBadge
                    tone={
                      row.status === 'PAID'
                        ? 'success'
                        : row.status === 'AWAITING_PAYMENT'
                          ? 'warning'
                          : 'neutral'
                    }
                  >
                    {t(`orderStatus_${row.status}`)}
                  </StatusBadge>
                ),
              },
              {
                key: 'total',
                header: t('admin-events:orders_total'),
                align: 'end',
                cell: (row) => vndDisplay.format(row.totalAmount),
              },
            ]}
          />
        )}
      </AdminResourceState>
    </AdminSection>
  );
}

function EventReviews({ eventId }: { eventId: string }) {
  const { t } = useTranslation('admin-events');
  const [reviews, retry] = useAdminResource(
    (signal) => getOperationsReviews({ eventId, status: 'ALL', size: 100 }, signal),
    eventId,
  );
  return (
    <AdminSection
      title={t('admin-events:event_reviewHistory')}
      actions={
        <Link className="admin-secondary-action ops-compact" to="/admin/event-review">
          {t('admin-events:event_openQueue')}
        </Link>
      }
    >
      <AdminResourceState resource={reviews} retry={retry}>
        {(page) => (
          <DataTable
            caption={t('admin-events:event_reviewHistory')}
            rows={page.content}
            rowKey={(row) => row.id}
            empty={<p>{t('admin-events:event_reviewsEmpty')}</p>}
            columns={[
              {
                key: 'show',
                header: t('admin-events:event_performance'),
                cell: (row) => row.title,
              },
              {
                key: 'state',
                header: t('admin-events:col_status'),
                cell: (row) => (
                  <StatusBadge tone={reviewTone(row.status)}>
                    {t(`review_${row.status}`)}
                  </StatusBadge>
                ),
              },
              {
                key: 'submitted',
                header: t('admin-events:review_submitted'),
                cell: (row) => formatAdminDateTime(row.submittedAt),
              },
              {
                key: 'publish',
                header: t('admin-events:review_publishAt'),
                cell: (row) => formatAdminDateTime(row.publishAt),
              },
              {
                key: 'reason',
                header: t('admin-events:review_reason'),
                cell: (row) => row.reason ?? '—',
              },
            ]}
          />
        )}
      </AdminResourceState>
    </AdminSection>
  );
}

function reviewTone(state: string) {
  if (state === 'SUBMITTED') return 'warning' as const;
  if (state === 'REJECTED' || state === 'MISSED') return 'danger' as const;
  if (state === 'RELEASED' || state === 'SCHEDULED') return 'success' as const;
  return 'neutral' as const;
}
