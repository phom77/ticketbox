import { AlertTriangle, BarChart3, Copy, Eye, Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useToast } from '../../components/feedback/toast-context';
import { getOperationsEvents, type OperationsEventRow } from '../../api/operations';
import { getSalesEventProgress, type SalesEventProgress } from '../../api/sales';
import {
  Badge,
  Button,
  ButtonLink,
  DataTable,
  EmptyState,
  FilterBar,
  LifecycleBadge,
  Menu,
  Page,
  PageHeader,
  SalesBadge,
  Thumbnail,
} from '../../components/ui';
import type { FilterChip } from '../../components/ui/FilterBar';
import { WorkspaceSelect } from '../../components/WorkspaceSelect';
import { formatAdminDateTime } from '../../features/format/adminDateTime';
import { eventStatusKey } from '../../features/operations/eventStatus';
import { DuplicateEventDialog } from './DuplicateEventDialog';
import { integer } from '../../features/reporting/salesFormat';
import { SoldMeter } from '../../features/workspace/SoldMeter';
import { useAdminResource } from '../../features/workspace/useAdminResource';
import '../../features/workspace/adminDashboardEvents.css';

const statuses = [
  'DRAFT',
  'IN_REVIEW',
  'CHANGES_REQUESTED',
  'SCHEDULED',
  'ON_SALE',
  'SOLD_OUT',
  'PAST',
  'CANCELLED',
] as const;

function concertPath(concert: OperationsEventRow) {
  const base = `/organizer/events/${encodeURIComponent(concert.id)}`;
  if (concert.actionPerformanceId) {
    const search = new URLSearchParams({ show: concert.actionPerformanceId });
    if (concert.changesRequested) search.set('step', 'review');
    return base + '?' + search;
  }
  return base;
}

/** The organizer's event list. Platform admins use the Events page under /admin/events. */
export function ConcertDirectoryPage() {
  const { t } = useTranslation();
  const [parameters, setParameters] = useSearchParams();
  const navigate = useNavigate();
  const toast = useToast();
  const [duplicating, setDuplicating] = useState<OperationsEventRow | null>(null);
  const query = parameters.get('q') ?? '';
  const status = parameters.get('status') ?? '';
  const page = Math.max(0, Math.min(1_000_000, parseInt(parameters.get('page') ?? '', 10) || 0));
  const [directory, retry] = useAdminResource(
    (signal) => getOperationsEvents('organizer', { query: query.trim(), status, page }, signal),
    JSON.stringify([query, status, page]),
  );
  const rows = directory.status === 'ready' ? directory.data.content : [];

  // One batched call per page of rows; a failure only leaves dashes.
  const ids = rows.map((row) => row.id).join(',');
  const [progress] = useAdminResource<Map<string, SalesEventProgress>>(async (signal) => {
    if (!ids) return new Map();
    const result = await getSalesEventProgress(ids.split(','), signal);
    return new Map(result.map((entry) => [entry.eventId, entry]));
  }, 'progress:' + ids);

  const filtered = Boolean(query || status || page);

  function change(key: string, value: string) {
    const next = new URLSearchParams(parameters);
    if (value) next.set(key, value);
    else next.delete(key);
    next.delete('page');
    setParameters(next, { replace: key === 'q' });
  }
  const clearAll = () => setParameters({}, { replace: true });

  const chips: FilterChip[] = status
    ? [
        {
          key: 'status',
          label:
            status === 'PREPARING' ? t('concert-directory:preparing') : t(eventStatusKey(status)),
          onRemove: () => change('status', ''),
        },
      ]
    : [];
  const create = (
    <ButtonLink
      variant="primary"
      to="/organizer/events/new"
      icon={<Plus size={17} aria-hidden="true" />}
    >
      {t('performances:createConcert')}
    </ButtonLink>
  );

  return (
    <Page>
      <PageHeader
        title={t('performances:eventList')}
        description={t('concert-directory:description')}
        actions={create}
      />
      <FilterBar
        search={{
          value: query,
          onChange: (value) => change('q', value.slice(0, 160)),
          label: t('concert-directory:search'),
          placeholder: t('concert-directory:searchPlaceholder'),
        }}
        chips={chips}
        onClearAll={clearAll}
      >
        <WorkspaceSelect
          label={t('concert-directory:status')}
          value={status}
          onChange={(value) => change('status', value)}
          options={[
            { value: '', label: t('concert-directory:allStatuses') },
            ...(status === 'PREPARING'
              ? [{ value: 'PREPARING', label: t('concert-directory:preparing') }]
              : []),
            ...statuses.map((value) => ({ value, label: t(eventStatusKey(value)) })),
          ]}
        />
      </FilterBar>
      {directory.status === 'error' ? (
        <div role="alert">
          <EmptyState
            icon={<AlertTriangle size={22} />}
            title={t('requestFailed')}
            action={
              <Button size="sm" onClick={retry}>
                {t('performances:refresh')}
              </Button>
            }
          />
        </div>
      ) : (
        <DataTable
          caption={t('performances:eventList')}
          loading={directory.status === 'loading'}
          rows={rows}
          rowKey={(row) => row.id}
          getRowHref={concertPath}
          filtered={filtered}
          onClearFilters={clearAll}
          empty={
            <>
              <p className="tb-empty-title">{t('performances:noManagedEvents')}</p>
              <p>{t('performances:noManagedEventsHelp')}</p>
              {create}
            </>
          }
          filteredEmpty={<p>{t('concert-directory:empty')}</p>}
          pagination={
            directory.status === 'ready'
              ? {
                  page: directory.data.number,
                  size: directory.data.size || 20,
                  total: directory.data.totalElements,
                  onPageChange: (next) => {
                    const search = new URLSearchParams(parameters);
                    if (next > 0) search.set('page', String(next));
                    else search.delete('page');
                    setParameters(search);
                  },
                }
              : undefined
          }
          columns={[
            {
              key: 'title',
              header: t('concert-directory:name'),
              cell: (row) => (
                <span className="adm-event-cell">
                  <Thumbnail src={row.posterUrl} alt="" fallback={row.title} />
                  <span>
                    <strong>{row.title}</strong>
                    <span className="adm-muted adm-block">
                      {t('performances:performanceCount', { count: row.performanceCount })}
                    </span>
                  </span>
                </span>
              ),
            },
            {
              key: 'next',
              header: t('performances:setupNextShowColumn'),
              mono: true,
              cell: (row) => formatAdminDateTime(row.nextStartsAt),
            },
            {
              key: 'status',
              header: t('concert-directory:status'),
              cell: (row) => (
                <span className="adm-block">
                  <span className="adm-badges">
                    <LifecycleBadge status={row.lifecycle} />
                    <SalesBadge status={row.sales} />
                    {row.changesRequested && (
                      <Badge tone="warning">{t(eventStatusKey('CHANGES_REQUESTED'))}</Badge>
                    )}
                    {row.contentChangeInReview && (
                      <Badge tone="info">{t('concert-directory:contentInReview')}</Badge>
                    )}
                  </span>
                  {row.changesRequested && row.changeReason && (
                    <span className="adm-muted adm-block">{row.changeReason}</span>
                  )}
                </span>
              ),
            },
            {
              key: 'sold',
              header: t('concert-directory:sold'),
              cell: (row) => {
                const figures = progress.status === 'ready' ? progress.data.get(row.id) : undefined;
                if (!figures) return '—';
                return figures.capacity && figures.capacity > 0 ? (
                  <SoldMeter sold={figures.netTickets} capacity={figures.capacity} />
                ) : (
                  t('operations-dashboard:salesTickets', {
                    tickets: integer.format(figures.netTickets),
                  })
                );
              },
            },
            {
              key: 'actions',
              header: t('concert-directory:actions'),
              hideHeader: true,
              interactive: true,
              align: 'end',
              cell: (row) => (
                <span className="adm-badges adm-badges-nowrap">
                  <ButtonLink
                    variant="primary"
                    size="sm"
                    to={concertPath(row)}
                    state={{ directorySearch: parameters.toString() }}
                  >
                    {t('concert-directory:open')}
                  </ButtonLink>
                  <Menu<'preview' | 'report' | 'duplicate'>
                    appearance="overflow"
                    label={t('concert-directory:actions')}
                    ariaLabel={t('concert-directory:actionsFor', { title: row.title })}
                    items={[
                      {
                        value: 'preview',
                        label: t('concert-directory:preview'),
                        icon: <Eye size={16} aria-hidden="true" />,
                        to: `/organizer/events/${encodeURIComponent(row.id)}/preview`,
                      },
                      {
                        value: 'report',
                        label: t('concert-directory:report'),
                        icon: <BarChart3 size={16} aria-hidden="true" />,
                        to: `/organizer/reports?${new URLSearchParams(
                          row.legacyConcertId
                            ? { concertId: row.legacyConcertId }
                            : { eventId: row.id },
                        )}`,
                      },
                      ...(row.legacyConcertId
                        ? []
                        : [
                            {
                              value: 'duplicate' as const,
                              label: t('concert-directory:duplicate'),
                              icon: <Copy size={16} aria-hidden="true" />,
                            },
                          ]),
                    ]}
                    onSelect={(value) => {
                      if (value === 'duplicate') setDuplicating(row);
                    }}
                  />
                </span>
              ),
            },
          ]}
        />
      )}
      {duplicating && (
        <DuplicateEventDialog
          source={duplicating}
          onClose={() => setDuplicating(null)}
          onDone={(created) => {
            toast.success(t('concert-directory:duplicateDone', { title: created.title }));
            setDuplicating(null);
            navigate('/organizer/events/' + encodeURIComponent(created.id));
          }}
        />
      )}
    </Page>
  );
}
