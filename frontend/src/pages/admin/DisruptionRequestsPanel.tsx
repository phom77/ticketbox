import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import {
  declineDisruptionRequest,
  listDisruptionRequests,
  type QueuedRequest,
  type RequestState,
} from '../../api/performanceScheduling';
import { DescriptionList } from '../../components/admin/DescriptionList';
import { StatusBadge } from '../../components/admin/StatusBadge';
import { useToast } from '../../components/feedback/toast-context';
import { formatLanguage } from '../../i18n';
import { formatPerformanceDateTime } from '../organizer/performanceDateTime';
import { ReviewCard, ReviewSection } from './review/ReviewCard';
import { QueueState } from './review/QueueState';
import type { QueueView } from './review/queueView';
import { useAdminResource } from './useAdminResource';

const historyStates: RequestState[] = ['ACCEPTED', 'DECLINED', 'WITHDRAWN'];

/** Platform queue of organizer cancel and postpone requests. Accepting opens the disruption workflow. */
export function DisruptionRequestsPanel({
  view = 'waiting',
  onChange,
}: {
  view?: QueueView;
  onChange?: () => void;
}) {
  const { t } = useTranslation('admin-events');
  const [revision, setRevision] = useState(0);
  const [resource, retry] = useAdminResource(async (signal) => {
    if (view === 'waiting') {
      const items = await listDisruptionRequests('REQUESTED', signal);
      return items.sort(
        (a, b) => Date.parse(a.request.requestedAt) - Date.parse(b.request.requestedAt),
      );
    }
    const lists = await Promise.all(
      historyStates.map((state) => listDisruptionRequests(state, signal)),
    );
    return lists
      .flat()
      .sort((a, b) => Date.parse(b.request.requestedAt) - Date.parse(a.request.requestedAt));
  }, view + revision);
  return (
    <>
      <p className="adm-muted review-intro">{t('admin-events:schedule_intro')}</p>
      <QueueState
        resource={resource}
        retry={retry}
        count={(items) => items.length}
        empty={t(view === 'waiting' ? 'review_scheduleEmpty' : 'review_historyEmpty')}
      >
        {(items) => (
          <ul className="review-list">
            {items.map((item) => (
              <li key={item.request.id}>
                <RequestCard
                  item={item}
                  onDecided={() => {
                    setRevision((value) => value + 1);
                    onChange?.();
                  }}
                />
              </li>
            ))}
          </ul>
        )}
      </QueueState>
    </>
  );
}

function RequestCard({ item, onDecided }: { item: QueuedRequest; onDecided: () => void }) {
  const { t } = useTranslation('admin-events');
  const toast = useToast();
  const locale = formatLanguage();
  const { request, title, venueName, startsAt, timezone } = item;
  const [declining, setDeclining] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const when = (value: string) => formatPerformanceDateTime(value, timezone, locale);
  const open = request.state === 'REQUESTED';

  async function decline() {
    setBusy(true);
    try {
      await declineDisruptionRequest(request.id, reason);
      toast.success(t('admin-events:schedule_declined'));
      onDecided();
    } catch (failure) {
      toast.error(failure instanceof Error ? failure.message : t('admin-events:state_error'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <ReviewCard
      title={title}
      waitingSince={open ? request.requestedAt : null}
      previewTo={`/admin/performance-operations?performance=${request.performanceId}`}
      previewLabel={t('admin-events:schedule_openPerformance')}
      badge={
        <StatusBadge tone={open ? 'warning' : request.state === 'ACCEPTED' ? 'success' : 'neutral'}>
          {t(`schedule_state_${request.state}`)}
        </StatusBadge>
      }
      footer={
        open ? (
          <div className="review-decision">
            {declining && (
              <div className="admin-field">
                <label htmlFor={`decline-${request.id}`}>
                  {t('admin-events:schedule_declineReason')}
                </label>
                <textarea
                  id={`decline-${request.id}`}
                  value={reason}
                  rows={2}
                  maxLength={1000}
                  onChange={(event) => setReason(event.target.value)}
                />
              </div>
            )}
            <div className="review-decision-buttons">
              <Link
                className="admin-primary-action"
                to={`/admin/performance-operations?performance=${request.performanceId}&request=${request.id}`}
              >
                {t('admin-events:schedule_open')}
              </Link>
              {declining ? (
                <>
                  <button
                    type="button"
                    className="admin-danger-action"
                    disabled={busy || !reason.trim()}
                    onClick={() => void decline()}
                  >
                    {t('admin-events:schedule_confirmDecline')}
                  </button>
                  <button
                    type="button"
                    className="admin-secondary-action"
                    onClick={() => setDeclining(false)}
                  >
                    {t('admin-events:schedule_cancel')}
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className="admin-secondary-action"
                  onClick={() => setDeclining(true)}
                >
                  {t('admin-events:schedule_decline')}
                </button>
              )}
            </div>
          </div>
        ) : undefined
      }
    >
      <ReviewSection title={t('admin-events:schedule_performance')}>
        <DescriptionList
          items={[
            { label: t('admin-events:review_startsAt'), value: when(startsAt) },
            { label: t('admin-events:col_venue'), value: venueName },
          ]}
        />
      </ReviewSection>
      <ReviewSection title={t('admin-events:schedule_request')}>
        <DescriptionList
          items={[
            { label: t('admin-events:schedule_kind'), value: t(`schedule_kind_${request.kind}`) },
            { label: t('admin-events:schedule_requestedAt'), value: when(request.requestedAt) },
            {
              label: t('admin-events:schedule_proposedStart'),
              value: request.proposedStartsAt ? when(request.proposedStartsAt) : null,
              hidden: request.kind !== 'POSTPONE',
            },
            { label: t('admin-events:schedule_reason'), value: request.reason },
          ]}
        />
      </ReviewSection>
    </ReviewCard>
  );
}
