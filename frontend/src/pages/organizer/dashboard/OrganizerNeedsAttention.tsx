import { CheckCircle2, FilePenLine, PauseCircle, PencilRuler, Undo2 } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  getOperationsEvents,
  getOperationsReport,
  type OperationsEventRow,
  type OperationsPerformanceRow,
  type OperationsPage,
} from '../../../api/operations';
import { getOrganizerRefundRequests } from '../../../api/refundRequests';
import { Button, Card, EmptyState, IconTile, List, ListItem } from '../../../components/ui';
import { formatAdminDateTime } from '../../../features/format/adminDateTime';
import { dashboardConcertPath } from '../../../features/operations-dashboard/dashboardContext';
import { integer } from '../../../features/reporting/salesFormat';
import { useSection, type Section } from './useSection';

const ROWS = 3;

const loadChanges = (signal: AbortSignal) =>
  getOperationsEvents('organizer', { status: 'CHANGES_REQUESTED', size: ROWS }, signal);
const loadDrafts = (signal: AbortSignal) =>
  getOperationsEvents('organizer', { status: 'PREPARING', size: ROWS }, signal);
const loadRefunds = (signal: AbortSignal) =>
  getOrganizerRefundRequests(['REQUESTED'], 0, signal, 1).then((page) => page.totalElements);
/** Scheduled or live performances whose sales are paused, with the total from the report. */
const loadPaused = async (signal: AbortSignal) => {
  const asOf = new Date().toISOString();
  const page = await getOperationsReport(
    'organizer',
    { status: 'SALES_PAUSED', asOf, size: ROWS },
    signal,
  );
  return { rows: page.content, total: page.totalElements };
};

function Group({ title, count, children }: { title: string; count: number; children: ReactNode }) {
  return (
    <section className="org-needs-group">
      <h3>
        {title} <span className="org-needs-count">{integer.format(count)}</span>
      </h3>
      {children}
    </section>
  );
}

/**
 * What an organizer can act on now, built from data that already exists: concerts with requested changes, refund
 * requests waiting, performances with paused sales and drafts in preparation. Each row links to the place to act.
 * Every source loads and fails alone; sources the grants do not allow are never requested.
 */
export function OrganizerNeedsAttention({
  events,
  finance,
}: {
  events: boolean;
  finance: boolean;
}) {
  const { t } = useTranslation('operations-dashboard');
  const changes = useSection(events ? loadChanges : null);
  const drafts = useSection(events ? loadDrafts : null);
  const paused = useSection(events ? loadPaused : null);
  const refunds = useSection(finance ? loadRefunds : null);

  const sources: { key: string; title: string; state: Section<unknown>; retry: () => void }[] = [
    ...(events
      ? [
          {
            key: 'changes',
            title: t('operations-dashboard:changesRequested'),
            state: changes[0],
            retry: changes[1],
          },
          {
            key: 'paused',
            title: t('operations-dashboard:needsPaused'),
            state: paused[0],
            retry: paused[1],
          },
          {
            key: 'drafts',
            title: t('operations-dashboard:preparing'),
            state: drafts[0],
            retry: drafts[1],
          },
        ]
      : []),
    ...(finance
      ? [
          {
            key: 'refunds',
            title: t('operations-dashboard:needsRefundsTitle'),
            state: refunds[0],
            retry: refunds[1],
          },
        ]
      : []),
  ];

  const changesPage =
    changes[0].status === 'ready' ? (changes[0].data as OperationsPage<OperationsEventRow>) : null;
  const draftsPage =
    drafts[0].status === 'ready' ? (drafts[0].data as OperationsPage<OperationsEventRow>) : null;
  const pausedData =
    paused[0].status === 'ready'
      ? (paused[0].data as { rows: OperationsPerformanceRow[]; total: number })
      : null;
  const pausedRows = pausedData?.rows ?? null;
  const pausedTotal = pausedData?.total ?? 0;
  const refundCount = refunds[0].status === 'ready' ? (refunds[0].data as number) : 0;

  const hasItems =
    (changesPage?.totalElements ?? 0) > 0 ||
    (draftsPage?.totalElements ?? 0) > 0 ||
    (pausedRows?.length ?? 0) > 0 ||
    refundCount > 0;
  const loading = sources.some((source) => source.state.status === 'loading');
  const failed = sources.filter((source) => source.state.status === 'error');

  return (
    <Card title={t('operations-dashboard:needsTitle')}>
      <div className="org-needs">
        {changesPage && changesPage.totalElements > 0 && (
          <Group
            title={t('operations-dashboard:changesRequested')}
            count={changesPage.totalElements}
          >
            <List label={t('operations-dashboard:changesRequested')}>
              {changesPage.content.map((item) => (
                <ListItem
                  key={item.id}
                  media={<IconTile icon={<FilePenLine size={18} />} tone="warning" />}
                  title={item.title}
                  meta={item.changeReason || t('operations-dashboard:needsChangesFallback')}
                  to={dashboardConcertPath(
                    'organizer',
                    item.id,
                    item.actionPerformanceId,
                    'review',
                  )}
                />
              ))}
              {changesPage.totalElements > changesPage.content.length && (
                <ListItem
                  inset={false}
                  title={t('operations-dashboard:needsViewAll', {
                    count: changesPage.totalElements,
                  })}
                  to="/organizer/events?status=CHANGES_REQUESTED"
                />
              )}
            </List>
          </Group>
        )}
        {refundCount > 0 && (
          <Group title={t('operations-dashboard:needsRefundsTitle')} count={refundCount}>
            <List label={t('operations-dashboard:needsRefundsTitle')}>
              <ListItem
                media={<IconTile icon={<Undo2 size={18} />} tone="info" />}
                title={t('operations-dashboard:needsRefunds', { count: refundCount })}
                meta={t('operations-dashboard:needsRefundsMeta')}
                to="/organizer/refund-requests"
              />
            </List>
          </Group>
        )}
        {pausedRows && pausedRows.length > 0 && (
          <Group title={t('operations-dashboard:needsPaused')} count={pausedTotal}>
            <List label={t('operations-dashboard:needsPaused')}>
              {pausedRows.slice(0, ROWS).map((row) => (
                <ListItem
                  key={row.id}
                  media={<IconTile icon={<PauseCircle size={18} />} tone="warning" />}
                  title={row.title}
                  meta={
                    row.startsAt
                      ? t('operations-dashboard:needsPausedMeta', {
                          when: formatAdminDateTime(row.startsAt),
                        })
                      : undefined
                  }
                  to={`/organizer/events/${encodeURIComponent(row.eventId)}?${new URLSearchParams({ show: row.id, step: 'tickets' })}`}
                />
              ))}
            </List>
          </Group>
        )}
        {draftsPage && draftsPage.totalElements > 0 && (
          <Group title={t('operations-dashboard:preparing')} count={draftsPage.totalElements}>
            <List label={t('operations-dashboard:preparing')}>
              {draftsPage.content.map((item) => (
                <ListItem
                  key={item.id}
                  media={<IconTile icon={<PencilRuler size={18} />} />}
                  title={item.title}
                  meta={t(
                    item.legacyConcertId
                      ? 'operations-dashboard:legacyDraftReadOnly'
                      : 'operations-dashboard:resumeDraft',
                  )}
                  to={dashboardConcertPath('organizer', item.id, item.actionPerformanceId)}
                />
              ))}
              {draftsPage.totalElements > draftsPage.content.length && (
                <ListItem
                  inset={false}
                  title={t('operations-dashboard:needsViewAllDrafts', {
                    count: draftsPage.totalElements,
                  })}
                  to="/organizer/events?status=PREPARING"
                />
              )}
            </List>
          </Group>
        )}
        {failed.map((source) => (
          <div key={source.key} role="alert" className="org-needs-failed">
            <span>{t('operations-dashboard:needsError', { title: source.title })}</span>
            <Button size="sm" onClick={source.retry}>
              {t('operations-dashboard:retry')}
            </Button>
          </div>
        ))}
        {loading && !hasItems && failed.length === 0 && (
          <p className="org-dash-muted" role="status">
            {t('operations-dashboard:loading')}
          </p>
        )}
        {!loading && !hasItems && failed.length === 0 && (
          <EmptyState
            icon={<CheckCircle2 size={22} />}
            title={t('operations-dashboard:needsClear')}
          />
        )}
      </div>
    </Card>
  );
}
