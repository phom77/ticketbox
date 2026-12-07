import { useState } from 'react';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import {
  getOperationsPerformanceReview,
  getOperationsReviews,
  type OperationsReviewRow,
} from '../../api/operations';
import { decidePerformanceReview, type PerformanceReview } from '../../api/performanceManagement';
import { Badge, DataTable, DescriptionList, FilterBar } from '../../components/ui';
import { WorkspaceSelect } from '../../components/WorkspaceSelect';
import { formatMoney } from '../../data/formatters';
import { useToast } from '../../components/feedback/toast-context';
import { formatAdminDateTime } from '../../features/format/adminDateTime';
import { previewPath } from './previewPath';
import { DecisionBar, ReviewCard, ReviewSection, type DecisionAction } from './review/ReviewCard';
import type { RowSummary } from './review/ReviewWorkspace';
import { DetailState, QueueState } from './review/QueueState';
import { ReviewWorkspace, type DetailResource } from './review/ReviewWorkspace';
import { useAdminResource } from '../../features/workspace/useAdminResource';
import type { QueueView } from './review/queueView';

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
  const historyState = view === 'history' && historyStates.includes(state) ? state : '';

  const [resource, retry, refresh] = useAdminResource(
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
    JSON.stringify([view, historyState, eventId, performanceId, concertId, organizationId]),
  );

  return (
    <>
      {view === 'history' && (
        <FilterBar>
          <WorkspaceSelect
            label={t('admin-events:review_stateFilter')}
            value={historyState}
            onChange={(value) => {
              const search = new URLSearchParams(parameters);
              if (value) search.set('state', value);
              else search.delete('state');
              search.delete('item');
              setParameters(search);
            }}
            options={[
              { value: '', label: t('admin-events:review_allDecided') },
              ...historyStates.map((value) => ({ value, label: t(`review_${value}`) })),
            ]}
          />
        </FilterBar>
      )}
      <QueueState
        resource={resource}
        retry={retry}
        count={(rows) => rows.length}
        empty={t(view === 'waiting' ? 'review_releasesEmpty' : 'review_historyEmpty')}
      >
        {(rows) => (
          <ReviewWorkspace
            rows={rows}
            view={view}
            listLabel={t('admin-events:review_tab_releases')}
            rowKey={(row) => row.id}
            rowVersion={(row) => row.revision}
            load={(row, signal) =>
              row.model === 'LEGACY' && row.legacyConcertId
                ? Promise.resolve(null)
                : getOperationsPerformanceReview(row.performanceId, signal)
            }
            summary={(row, detail) => releaseSummary(row, detail, organizations, t)}
            renderDetail={({ row, detail, reload, decided }) => (
              <ReleaseDetail
                row={row}
                detail={detail}
                retry={reload}
                organization={
                  row.organizationId ? organizations.get(row.organizationId) : undefined
                }
                onDecided={decided}
              />
            )}
            onDecided={() => {
              refresh();
              onChange();
            }}
          />
        )}
      </QueueState>
    </>
  );
}

type ReviewDetailData = PerformanceReview | null;

function releaseSummary(
  row: OperationsReviewRow,
  detail: DetailResource<ReviewDetailData>,
  organizations: Map<string, string>,
  t: TFunction<'admin-events'>,
): RowSummary {
  const review = detail.status === 'ready' ? (detail.data ?? undefined) : undefined;
  const state = review?.state ?? row.status;
  const offers = review?.summary.offers.filter((offer) => offer.active) ?? [];
  const facts = review
    ? [
        formatAdminDateTime(review.summary.startsAt),
        review.summary.venueName,
        t('admin-events:review_ticketTypeCount', { count: offers.length }),
      ].filter((fact): fact is string => Boolean(fact))
    : [];
  return {
    title: row.title,
    organization: row.organizationId ? organizations.get(row.organizationId) : undefined,
    kind: t('admin-events:review_kind_release'),
    waitingSince: row.status === 'SUBMITTED' ? row.submittedAt : null,
    badge: <Badge tone={stateTone(state)}>{t(`review_${state}`)}</Badge>,
    facts,
  };
}

function ReleaseDetail({
  row,
  detail,
  retry,
  organization,
  onDecided,
}: {
  row: OperationsReviewRow;
  detail: DetailResource<ReviewDetailData>;
  retry: () => void;
  organization?: string;
  onDecided: () => void;
}) {
  const { t } = useTranslation('admin-events');
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const legacy = row.model === 'LEGACY' && row.legacyConcertId;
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
      badge={<Badge tone={stateTone(state)}>{t(`review_${state}`)}</Badge>}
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
      {legacy && <p className="rv-muted">{t('admin-events:review_legacy')}</p>}
      {!legacy && (
        <DetailState
          status={detail.status}
          error={t('admin-events:review_detailError')}
          retry={retry}
        />
      )}
      {summary && review && (
        <>
          <div className="rv-grid">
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
                  {
                    label: t('admin-events:event_description'),
                    value: summary.description,
                    wide: true,
                  },
                ]}
              />
            </ReviewSection>
          </div>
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
                  numeric: true,
                  cell: (offer) => formatMoney(offer.price),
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
