import { useMemo, useState } from 'react';
import { Pencil } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useParams, useSearchParams } from 'react-router-dom';
import { getSellThrough } from '../../api/management/insights';
import { getOperationsEvent, getOperationsReviews } from '../../api/operations';
import { getAdminOrders } from '../../api/management/orders';
import type { Order } from '../../api/orders';
import { getAdminSalesSummary, getAdminSalesTrend, type SalesSummary } from '../../api/sales';
import {
  BarChart,
  Badge,
  Button,
  ButtonLink,
  Callout,
  Card,
  DataTable,
  DescriptionList,
  KpiCard,
  LifecycleBadge,
  Page,
  PageHeader,
  SalesBadge,
  SegmentedControl,
  Tabs,
  Thumbnail,
} from '../../components/ui';
import { formatCompactMoney, formatMoney } from '../../data/formatters';
import { formatAdminDateTime } from '../../features/format/adminDateTime';
import { bucketPoints, integer } from '../../features/reporting/salesFormat';
import { presetRange } from '../../features/reporting/salesPeriod';
import { vndDisplay } from '../../features/reporting/useDisplayMoney';
import { ResourceView } from './ResourceView';
import { SoldMeter } from '../../features/workspace/SoldMeter';
import { useAdminResource } from '../../features/workspace/useAdminResource';
import { useOrganizationNames } from './useOrganizationNames';
import '../../features/workspace/adminDashboardEvents.css';

const tabs = ['overview', 'performances', 'sales', 'orders', 'reviews'] as const;
type Tab = (typeof tabs)[number];
const TAB_PREFIX = 'event-workspace';
const OVERVIEW_ROWS = 5;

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

  function selectTab(value: Tab) {
    const next = new URLSearchParams(params);
    if (value === 'overview') next.delete('tab');
    else next.set('tab', value);
    setParams(next, { replace: true });
  }

  if (event.status !== 'ready')
    return (
      <Page>
        <PageHeader
          title={t('admin-events:event_title')}
          back={{ to: '/admin/events', label: t('admin-events:event_back') }}
        />
        <Card>
          <ResourceView resource={event} retry={retry}>
            {() => null}
          </ResourceView>
        </Card>
      </Page>
    );

  const data = event.data;
  const owner = data.organizationId
    ? (organizations.get(data.organizationId) ?? t('admin-events:events_unknownOrganization'))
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
    <Page>
      <PageHeader
        variant="entity"
        back={{ to: '/admin/events', label: t('admin-events:event_back') }}
        media={<Thumbnail src={data.posterUrl} alt="" fallback={data.title} size="lg" />}
        title={data.title}
        badges={
          <>
            <LifecycleBadge status={data.lifecycle} />
            <SalesBadge status={data.sales} />
          </>
        }
        meta={t('admin-events:events_performanceCount', { count: data.performances.length })}
        description={t('admin-events:event_owner', { organization: owner })}
        actions={
          <>
            <ButtonLink to={report}>{t('admin-events:event_report')}</ButtonLink>
            {edit && (
              <ButtonLink
                variant="primary"
                to={edit}
                icon={<Pencil size={17} aria-hidden="true" />}
              >
                {t('admin-events:event_edit')}
              </ButtonLink>
            )}
          </>
        }
      />
      {!data.organizationId && <Callout tone="info" title={t('admin-events:event_noOwnerNote')} />}
      <div className="adm-tabs">
        <Tabs
          label={t('admin-events:event_tabs')}
          idPrefix={TAB_PREFIX}
          value={tab}
          onChange={selectTab}
          tabs={tabs.map((value) => ({ value, label: t(`event_tab_${value}`) }))}
        />
      </div>
      <div
        role="tabpanel"
        id={`${TAB_PREFIX}-${tab}`}
        aria-labelledby={`${TAB_PREFIX}-tab-${tab}`}
        tabIndex={0}
        className="adm-tabpanel"
      >
        {tab === 'overview' && (
          <div className="adm-overview">
            <Card title={t('admin-events:event_details')}>
              <DescriptionList
                items={[
                  { label: t('admin-events:event_owner_label'), value: owner },
                  { label: t('admin-events:event_category'), value: data.category },
                  {
                    label: t('admin-events:events_colNext'),
                    value: formatAdminDateTime(data.nextStartsAt),
                  },
                  {
                    label: t('admin-events:event_performances'),
                    value: integer.format(data.performances.length),
                  },
                  {
                    label: t('admin-events:event_description'),
                    value: data.description,
                    wide: true,
                  },
                ]}
              />
            </Card>
            <Card
              title={t('admin-events:event_performances')}
              padding="none"
              action={
                data.performances.length > OVERVIEW_ROWS ? (
                  <Button size="sm" onClick={() => selectTab('performances')}>
                    {t('admin-events:event_viewAllPerformances')}
                  </Button>
                ) : undefined
              }
            >
              <Performances event={data} limit={OVERVIEW_ROWS} />
            </Card>
          </div>
        )}
        {tab === 'performances' && (
          <Card title={t('admin-events:event_performances')} padding="none">
            <Performances event={data} />
          </Card>
        )}
        {tab === 'sales' && <EventSales eventId={data.id} />}
        {tab === 'orders' && <EventOrders event={data} />}
        {tab === 'reviews' && <EventReviews eventId={data.id} />}
      </div>
    </Page>
  );
}

type EventDetail = Awaited<ReturnType<typeof getOperationsEvent>>;

function Performances({ event, limit }: { event: EventDetail; limit?: number }) {
  const { t } = useTranslation('admin-events');
  const rows = limit ? event.performances.slice(0, limit) : event.performances;
  const ids = rows.map((row) => row.id);
  // Stock is a nicety: when it cannot be read the column shows dashes.
  const [stock] = useAdminResource(
    async (signal) =>
      ids.length
        ? new Map(
            (await getSellThrough(ids, signal).catch(() => [])).map((row) => [
              row.performanceId,
              row,
            ]),
          )
        : new Map(),
    ids.join(','),
  );
  return (
    <DataTable
      caption={t('admin-events:event_performances')}
      rows={rows}
      rowKey={(row) => row.id}
      getRowHref={(row) =>
        '/admin/performance-operations?' + new URLSearchParams({ performance: row.id })
      }
      empty={<p>{t('admin-events:event_noPerformances')}</p>}
      columns={[
        {
          key: 'start',
          header: t('admin-events:col_start'),
          mono: true,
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
            <span className="adm-badges">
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
        {
          key: 'sold',
          header: t('admin-events:col_sold'),
          cell: (row) => {
            const figures = stock.status === 'ready' ? stock.data.get(row.id) : undefined;
            return figures ? <SoldMeter sold={figures.sold} capacity={figures.capacity} /> : '—';
          },
        },
      ]}
    />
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
    <div className="adm-stack">
      <div className="adm-toolbar">
        <SegmentedControl
          label={t('admin-events:dashboard_period')}
          value={period}
          onChange={setPeriod}
          options={salesPeriods.map((value) => ({ value, label: t(`period_${value}`) }))}
        />
      </div>
      <ResourceView resource={summary} retry={retrySummary}>
        {(data: SalesSummary) => (
          <div className="adm-kpis">
            <KpiCard
              label={t('admin-events:dashboard_netSales')}
              value={vndDisplay.format(data.netSales ?? 0)}
            />
            <KpiCard
              label={t('admin-events:dashboard_tickets')}
              value={integer.format(data.netTickets)}
            />
            <KpiCard
              label={t('admin-events:dashboard_orders')}
              value={integer.format(data.orders)}
            />
            <KpiCard
              label={t('admin-events:dashboard_refunds')}
              value={vndDisplay.format(data.refunds ?? 0)}
            />
          </div>
        )}
      </ResourceView>
      <Card title={t('admin-events:event_salesTitle')}>
        <ResourceView resource={trend} retry={retryTrend}>
          {(data) => {
            if (data.buckets.length === 0)
              return <p className="adm-muted">{t('admin-events:dashboard_trendEmpty')}</p>;
            const points = bucketPoints(data.buckets, data.groupBy);
            return (
              <BarChart
                label={t('admin-events:event_salesTitle')}
                categories={points.map((point) => point.label)}
                axisLabels={points.map((point) => point.axis)}
                series={[
                  {
                    key: 'sales',
                    label: t('admin-events:dashboard_netSales'),
                    tone: 'chart-1',
                    values: points.map((point) => vndDisplay.convert(point.revenue ?? 0)),
                  },
                ]}
                formatValue={vndDisplay.formatConverted}
                formatAxis={(value) => formatCompactMoney(value, vndDisplay.currency)}
                height={240}
              />
            );
          }}
        </ResourceView>
      </Card>
    </div>
  );
}

function orderTone(status: Order['status']) {
  if (status === 'PAID') return 'success' as const;
  if (status === 'AWAITING_PAYMENT') return 'warning' as const;
  return 'neutral' as const;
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
    <Card title={t('admin-events:event_tab_orders')} padding="none">
      <ResourceView resource={orders} retry={retry}>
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
                mono: true,
                cell: (row) => row.referenceCode ?? row.id.slice(0, 8),
              },
              {
                key: 'date',
                header: t('admin-events:orders_placed'),
                mono: true,
                cell: (row) => formatAdminDateTime(row.createdAt),
              },
              {
                key: 'status',
                header: t('admin-events:col_status'),
                cell: (row) => (
                  <Badge tone={orderTone(row.status)}>{t(`orderStatus_${row.status}`)}</Badge>
                ),
              },
              {
                key: 'total',
                header: t('admin-events:orders_total'),
                numeric: true,
                cell: (row) => formatMoney(row.totalAmount, row.currency ?? 'VND'),
              },
            ]}
          />
        )}
      </ResourceView>
    </Card>
  );
}

function EventReviews({ eventId }: { eventId: string }) {
  const { t } = useTranslation('admin-events');
  const [reviews, retry] = useAdminResource(
    (signal) => getOperationsReviews({ eventId, status: 'ALL', size: 100 }, signal),
    eventId,
  );
  return (
    <Card
      title={t('admin-events:event_reviewHistory')}
      padding="none"
      action={
        <ButtonLink size="sm" to="/admin/event-review">
          {t('admin-events:event_openQueue')}
        </ButtonLink>
      }
    >
      <ResourceView resource={reviews} retry={retry}>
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
                  <Badge tone={reviewTone(row.status)}>{t(`review_${row.status}`)}</Badge>
                ),
              },
              {
                key: 'submitted',
                header: t('admin-events:review_submitted'),
                mono: true,
                cell: (row) => formatAdminDateTime(row.submittedAt),
              },
              {
                key: 'publish',
                header: t('admin-events:review_publishAt'),
                mono: true,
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
      </ResourceView>
    </Card>
  );
}

function reviewTone(state: string) {
  if (state === 'SUBMITTED') return 'warning' as const;
  if (state === 'REJECTED' || state === 'MISSED') return 'danger' as const;
  if (state === 'RELEASED' || state === 'SCHEDULED') return 'success' as const;
  return 'neutral' as const;
}
