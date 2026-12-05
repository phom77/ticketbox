import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import { ApiClientError } from '../../api/client';
import {
  decideContentRevision,
  getContentRevisionQueue,
  getContentRevisionReview,
  type ContentQueueRow,
  type ContentState,
  type RevisionState,
} from '../../api/eventContent';
import {
  Badge,
  ButtonLink,
  Card,
  DescriptionList,
  FilterBar,
  Pagination,
} from '../../components/ui';
import { WorkspaceSelect } from '../../components/WorkspaceSelect';
import { useToast } from '../../components/feedback/toast-context';
import { describeClassification } from '../../features/discovery/classification';
import {
  ageRatingLabelKey,
  contentDifferences,
  revisionLabelKey,
  type ContentDifference,
} from '../../features/event/eventContent';
import { previewPath } from './previewPath';
import { DecisionBar, ReviewCard, ReviewSection, type DecisionAction } from './review/ReviewCard';
import { DetailState, QueueState } from './review/QueueState';
import type { QueueView } from './review/queueView';
import { useAdminResource } from './useAdminResource';

const historyStates: RevisionState[] = ['CHANGES_REQUESTED', 'REJECTED', 'APPROVED'];
const PAGE_SIZE = 10;

function fieldLabelKey(field: ContentDifference['field']) {
  switch (field) {
    case 'title':
      return 'event-content:diffTitle';
    case 'description':
      return 'event-content:diffDescription';
    case 'translationVi':
      return 'event-content:diffTranslationVi';
    case 'translationEn':
      return 'event-content:diffTranslationEn';
    case 'artistBio':
      return 'event-content:artistBio';
    case 'ageRating':
      return 'event-content:ageRating';
    case 'refundPolicy':
      return 'event-content:refundPolicy';
    case 'classification':
      return 'event-content:diffClassification';
    case 'poster':
      return 'event-content:posterTitle';
  }
}

function tone(state: RevisionState) {
  if (state === 'SUBMITTED') return 'warning' as const;
  if (state === 'REJECTED') return 'danger' as const;
  if (state === 'APPROVED') return 'success' as const;
  return 'neutral' as const;
}

/** The Content changes tab: submitted event content revisions, oldest first, and their decisions. */
export function ContentChangesQueue({
  organizations = new Map<string, string>(),
  view = 'waiting',
  onChange,
}: {
  organizations?: Map<string, string>;
  view?: QueueView;
  onChange?: () => void;
}) {
  const { t } = useTranslation('admin-events');
  const [parameters, setParameters] = useSearchParams();
  const requested = parameters.get('state') as RevisionState | null;
  const historyState =
    view === 'history' && requested && historyStates.includes(requested) ? requested : null;
  const page = Math.max(0, (parseInt(parameters.get('page') ?? '', 10) || 1) - 1);
  const [revision, setRevision] = useState(0);

  const [resource, retry] = useAdminResource(
    async (signal) => {
      if (view === 'waiting') {
        const result = await getContentRevisionQueue('SUBMITTED', 0, signal);
        return [...result.content].sort(
          (a, b) => Date.parse(a.submittedAt ?? '') - Date.parse(b.submittedAt ?? ''),
        );
      }
      const results = await Promise.all(
        (historyState ? [historyState] : historyStates).map((state) =>
          getContentRevisionQueue(state, 0, signal),
        ),
      );
      return results
        .flatMap((result) => result.content)
        .sort((a, b) => Date.parse(b.submittedAt ?? '') - Date.parse(a.submittedAt ?? ''));
    },
    JSON.stringify([view, historyState, revision]),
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
        <FilterBar>
          <WorkspaceSelect
            label={t('admin-events:review_stateFilter')}
            value={historyState ?? ''}
            onChange={(value) => {
              const search = new URLSearchParams(parameters);
              if (value) search.set('state', value);
              else search.delete('state');
              search.delete('page');
              setParameters(search);
            }}
            options={[
              { value: '', label: t('admin-events:review_allDecided') },
              ...historyStates.map((value) => ({ value, label: t(revisionLabelKey(value)) })),
            ]}
          />
        </FilterBar>
      )}
      <QueueState
        resource={resource}
        retry={retry}
        count={(rows) => rows.length}
        empty={t(view === 'waiting' ? 'review_contentEmpty' : 'review_historyEmpty')}
      >
        {(rows) => (
          <>
            <ul className="rv-list">
              {rows.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE).map((row) => (
                <li key={row.eventId + row.revision}>
                  <ContentChangeCard
                    row={row}
                    organization={
                      row.organizationId ? organizations.get(row.organizationId) : undefined
                    }
                    onChange={() => {
                      setRevision((value) => value + 1);
                      onChange?.();
                    }}
                  />
                </li>
              ))}
            </ul>
            <Pagination page={page} size={PAGE_SIZE} total={rows.length} onPageChange={setPage} />
          </>
        )}
      </QueueState>
    </>
  );
}

function ContentChangeCard({
  row,
  organization,
  onChange,
}: {
  row: ContentQueueRow;
  organization?: string;
  onChange: () => void;
}) {
  const { t } = useTranslation();
  const tt = useTranslation('admin-events').t;
  const toast = useToast();
  const [reload, setReload] = useState(0);
  const [stale, setStale] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [detail, retry] = useAdminResource<ContentState>(
    (signal) => getContentRevisionReview(row.eventId, signal),
    row.eventId + row.revision + reload,
  );
  const state = detail.status === 'ready' ? detail.data : undefined;
  const revision = state?.revision ?? undefined;

  async function decide(action: DecisionAction, reason: string) {
    if (!state || !revision || action === 'HOLD') return;
    setBusy(true);
    setError('');
    try {
      const updated = await decideContentRevision(
        state.event.id,
        action,
        revision.revision,
        reason,
      );
      toast.success(
        tt('review_saved', {
          state: updated.revision ? t(revisionLabelKey(updated.revision.state)) : '',
        }),
      );
      onChange();
    } catch (failure) {
      if (failure instanceof ApiClientError && failure.status === 409) {
        // Someone else decided or the organizer changed the revision: show what it is now.
        setStale(true);
        setReload((value) => value + 1);
      } else setError(failure instanceof Error ? failure.message : tt('state_error'));
    } finally {
      setBusy(false);
    }
  }

  const differences =
    state && revision
      ? contentDifferences(state.event, revision, (value) => describeClassification(value, t))
      : [];
  const display = (entry: ContentDifference, value: string) => {
    if (entry.field === 'poster')
      return value ? <img className="rv-poster" src={value} alt="" /> : '—';
    if (entry.field === 'ageRating')
      return value ? t(ageRatingLabelKey(value as Parameters<typeof ageRatingLabelKey>[0])) : '—';
    return value || '—';
  };

  return (
    <ReviewCard
      title={row.title}
      organization={organization}
      waitingSince={row.state === 'SUBMITTED' ? row.submittedAt : null}
      previewTo={previewPath(row.eventId, row.organizationId)}
      badge={<Badge tone={tone(row.state)}>{t(revisionLabelKey(row.state))}</Badge>}
      footer={
        revision?.state === 'SUBMITTED' ? (
          <DecisionBar
            approveLabel={t('event-content:approveContent')}
            busy={busy}
            error={error}
            onDecide={(action, reason) => void decide(action, reason)}
          />
        ) : undefined
      }
    >
      <DetailState status={detail.status} error={tt('review_detailError')} retry={retry} />
      {stale && (
        <p role="alert" className="rv-muted">
          {t('event-content:decisionStale')}
        </p>
      )}
      {state && revision && (
        <>
          <ReviewSection plain title={tt('review_changes')}>
            <ul className="rv-diff-list" aria-label={t('event-content:diffTitleRegion')}>
              {differences.map((entry) => (
                <li key={entry.field} data-changed={entry.changed || undefined}>
                  <Card
                    inset
                    headingLevel={3}
                    title={t(fieldLabelKey(entry.field))}
                    action={
                      entry.changed ? (
                        <Badge tone="info">{t('event-content:diffChanged')}</Badge>
                      ) : undefined
                    }
                  >
                    <DescriptionList
                      items={[
                        {
                          label: t('event-content:liveVersion'),
                          value: (
                            <span className="rv-diff-text">{display(entry, entry.current)}</span>
                          ),
                        },
                        {
                          label: t('event-content:proposedVersion'),
                          value: (
                            <span className="rv-diff-text">{display(entry, entry.proposed)}</span>
                          ),
                        },
                      ]}
                    />
                  </Card>
                </li>
              ))}
            </ul>
            <div>
              <ButtonLink size="sm" to={'/admin/events/' + encodeURIComponent(state.event.id)}>
                {t('event-content:openEvent')}
              </ButtonLink>
            </div>
          </ReviewSection>
          {revision.reason && (
            <ReviewSection title={tt('review_decisionReason')}>
              <p>{revision.reason}</p>
            </ReviewSection>
          )}
        </>
      )}
    </ReviewCard>
  );
}
