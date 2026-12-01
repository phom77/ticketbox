import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import {
  getOperationsPerformanceReview,
  getOperationsReviews,
  type OperationsReviewRow,
} from '../../api/operations';
import { decidePerformanceReview, type PerformanceReview } from '../../api/performanceManagement';
import { DataTable } from '../../components/admin/DataTable';
import { DescriptionList } from '../../components/admin/DescriptionList';
import { StatusBadge } from '../../components/admin/StatusBadge';
import { WorkspaceSelect } from '../../components/WorkspaceSelect';
import { useToast } from '../../components/feedback/toast-context';
import { formatAdminDateTime } from '../../features/format/adminDateTime';
import { vndDisplay } from '../../features/reporting/useDisplayMoney';
import { previewPath } from './previewPath';
import {
  DecisionBar,
  QueuePager,
  ReviewCard,
  ReviewSection,
  type DecisionAction,
} from './review/ReviewCard';
import { QueueState } from './review/QueueState';
import { useAdminResource } from './useAdminResource';
import type { QueueView } from './review/queueView';

const PAGE_SIZE = 10;
const historyStates = ['SCHEDULED', 'CHANGES_REQUESTED', 'REJECTED', 'HELD', 'RELEASED', 'MISSED'];

function stateTone(state: string) {
  if (state === 'SUBMITTED') return 'warning' as const;
  if (state === 'REJECTED' || state === 'MISSED') return 'danger' as const;
  if (state === 'RELEASED' || state === 'SCHEDULED') return 'success' as const;
  return 'neutral' as const;
}

/** The Releases tab: performance releases waiting for a decision, oldest first, and the decided ones. */
export function ReleaseQueue({
  organizations,
  view,
  onChange,
}: {
  organizations: Map<string, string>;
  view: QueueView;
  onChange: () => void;
}) {
  const { t } = useTranslation('admin-events');
  const [parameters, setParameters] = useSearchParams();
  const state = parameters.get('state') ?? '';
  const eventId = parameters.get('eventId') ?? undefined;
  const performanceId = parameters.get('performanceId') ?? undefined;
  const concertId = parameters.get('concertId') ?? undefined;
  const organizationId = parameters.get('organizationId') ?? undefined;
  const page = Math.max(0, (parseInt(parameters.get('page') ?? '', 10) || 1) - 1);
  const [revision, setRevision] = useState(0);
  const historyState = view === 'history' && historyStates.includes(state) ? state : '';

  const [resource, retry] = useAdminResource(
    async (signal) => {
      const result = await getOperationsReviews(
        {
          status: view === 'waiting' ? 'SUBMITTED' : historyState || 'ALL',
          eventId,
          performanceId,
          concertId,
          organizationId,
          size: 100,
        },
        signal,
      );
      const rows = result.content.filter(
        (row) => (view === 'waiting') === (row.status === 'SUBMITTED'),
      );
      const time = (row: OperationsReviewRow) => Date.parse(row.submittedAt);
      return rows.sort((a, b) => (view === 'waiting' ? time(a) - time(b) : time(b) - time(a)));
    },
    JSON.stringify([
      view,
      historyState,
      eventId,
      performanceId,
      concertId,
      organizationId,
      revision,
    ]),
  );

  function setPage(next: number) {
    const search = new URLSearchParams(parameters);
    if (next > 0) search.set('page', String(next + 1));
    else search.delete('page');
    setParameters(search);
  }

  return (
    <>
      {view === 'history' && (
        <div className="review-filters">
          <WorkspaceSelect
            label={t('admin-events:review_stateFilter')}
            value={historyState}
            onChange={(value) => {
              const search = new URLSearchParams(parameters);
              if (value) search.set('state', value);
              else search.delete('state');
              search.delete('page');
              setParameters(search);
            }}
            options={[
              { value: '', label: t('admin-events:review_allDecided') },
              ...historyStates.map((value) => ({ value, label: t(`review_${value}`) })),
            ]}
          />
        </div>
      )}
      <QueueState
        resource={resource}
        retry={retry}
        count={(rows) => rows.length}
        empty={t(view === 'waiting' ? 'review_releasesEmpty' : 'review_historyEmpty')}
      >
        {(rows) => (
          <>
            <ul className="review-list">
              {rows.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE).map((row) => (
                <li key={row.id}>
                  <ReleaseCard
                    row={row}
                    organization={
                      row.organizationId ? organizations.get(row.organizationId) : undefined
                    }
                    onDecided={() => {
                      setRevision((value) => value + 1);
                      onChange();
                    }}
                  />
                </li>
              ))}
            </ul>
            <QueuePager page={page} size={PAGE_SIZE} total={rows.length} onPage={setPage} />
          </>
        )}
      </QueueState>
    </>
  );
}

function ReleaseCard({
  row,
  organization,
  onDecided,
}: {
  row: OperationsReviewRow;
  organization?: string;
  onDecided: () => void;
}) {
  const { t } = useTranslation('admin-events');
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const legacy = row.model === 'LEGACY' && row.legacyConcertId;
  const [detail, retry] = useAdminResource(
    (signal) =>
      legacy ? Promise.resolve(null) : getOperationsPerformanceReview(row.performanceId, signal),
    row.performanceId + row.revision,
  );
  const review: PerformanceReview | undefined =
    detail.status === 'ready' ? (detail.data ?? undefined) : undefined;

  async function decide(action: DecisionAction, reason: string) {
    if (!review) return;
    setBusy(true);
    setError('');
    try {
      const updated = await decidePerformanceReview(row.performanceId, review.id, action, reason);
      toast.success(t('admin-events:review_saved', { state: t(`review_${updated.state}`) }));
      onDecided();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : t('admin-events:state_error'));
    } finally {
      setBusy(false);
    }
  }

  const summary = review?.summary;
  const offers = summary?.offers.filter((offer) => offer.active) ?? [];
  const state = review?.state ?? row.status;
  return (
    <ReviewCard
      title={row.title}
      organization={organization}
      waitingSince={row.status === 'SUBMITTED' ? row.submittedAt : null}
      previewTo={previewPath(row.eventId, row.organizationId)}
      badge={<StatusBadge tone={stateTone(state)}>{t(`review_${state}`)}</StatusBadge>}
      footer={
        review && (review.state === 'SUBMITTED' || review.state === 'SCHEDULED') ? (
          <DecisionBar
            approveLabel={t('admin-events:review_approve')}
            mode={review.state === 'SUBMITTED' ? 'decide' : 'hold'}
            busy={busy}
            error={error}
            onDecide={(action, reason) => void decide(action, reason)}
          />
        ) : undefined
      }
    >
      {legacy && <p className="adm-muted">{t('admin-events:review_legacy')}</p>}
      {!legacy && detail.status === 'loading' && (
        <p className="adm-muted" role="status">
          {t('admin-events:state_loading')}
        </p>
      )}
      {!legacy && detail.status === 'error' && (
        <div className="adm-inline-error">
          <p role="alert">{t('admin-events:review_detailError')}</p>
          <button type="button" className="admin-secondary-action ops-compact" onClick={retry}>
            {t('admin-events:state_retry')}
          </button>
        </div>
      )}
      {summary && review && (
        <>
          <ReviewSection title={t('admin-events:review_schedule')}>
            <DescriptionList
              items={[
                {
                  label: t('admin-events:review_startsAt'),
                  value: formatAdminDateTime(summary.startsAt),
                },
                {
                  label: t('admin-events:review_saleStarts'),
                  value: formatAdminDateTime(summary.saleStartAt),
                },
                {
                  label: t('admin-events:review_saleEnds'),
                  value: formatAdminDateTime(summary.saleEndAt),
                },
                {
                  label: t('admin-events:review_releaseAt'),
                  value: review.publishAt
                    ? formatAdminDateTime(review.publishAt)
                    : t('admin-events:review_releaseOnApproval'),
                },
              ]}
            />
          </ReviewSection>
          <ReviewSection title={t('admin-events:review_venue')}>
            <DescriptionList
              items={[
                { label: t('admin-events:col_venue'), value: summary.venueName },
                { label: t('admin-events:review_room'), value: summary.spaceName },
                {
                  label: t('admin-events:review_visibility'),
                  value: t(summary.publicVisible ? 'review_public' : 'review_private'),
                },
                { label: t('admin-events:event_description'), value: summary.description },
              ]}
            />
          </ReviewSection>
          <ReviewSection title={t('admin-events:review_tickets')}>
            <DataTable
              caption={t('admin-events:review_tickets')}
              rows={offers}
              rowKey={(offer) => offer.name}
              empty={<p>{t('admin-events:review_noTickets')}</p>}
              columns={[
                {
                  key: 'name',
                  header: t('admin-events:review_ticketName'),
                  cell: (offer) => offer.name,
                },
                {
                  key: 'price',
                  header: t('admin-events:review_price'),
                  align: 'end',
                  cell: (offer) => vndDisplay.format(offer.price),
                },
                {
                  key: 'window',
                  header: t('admin-events:review_saleWindow'),
                  cell: (offer) =>
                    `${formatAdminDateTime(offer.saleStartAt)} – ${formatAdminDateTime(offer.saleEndAt)}`,
                },
              ]}
            />
          </ReviewSection>
          {review.reason && (
            <ReviewSection title={t('admin-events:review_decisionReason')}>
              <p>{review.reason}</p>
            </ReviewSection>
          )}
        </>
      )}
    </ReviewCard>
  );
}
