import { useState } from 'react';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import {
  declineDisruptionRequest,
  listDisruptionRequests,
  type QueuedRequest,
  type RequestState,
} from '../../api/performanceScheduling';
import { Badge, Button, ButtonLink, DescriptionList, Field, TextArea } from '../../components/ui';
import { useToast } from '../../components/feedback/toast-context';
import { formatLanguage } from '../../i18n';
import { formatPerformanceDateTime } from '../../features/performance/performanceDateTime';
import { ReviewCard, ReviewSection } from './review/ReviewCard';
import { QueueState } from './review/QueueState';
import { ReviewWorkspace, type RowSummary } from './review/ReviewWorkspace';
import type { QueueView } from './review/queueView';
import { useAdminResource } from '../../features/workspace/useAdminResource';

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
  const locale = formatLanguage();
  const [resource, retry, refresh] = useAdminResource(async (signal) => {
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
  }, view);
  return (
    <>
      <p className="rv-muted">{t('admin-events:schedule_intro')}</p>
      <QueueState
        resource={resource}
        retry={retry}
        count={(items) => items.length}
        empty={t(view === 'waiting' ? 'review_scheduleEmpty' : 'review_historyEmpty')}
      >
        {(items) => (
          <ReviewWorkspace
            rows={items}
            view={view}
            listLabel={t('admin-events:review_tab_schedule')}
            rowKey={(item) => item.request.id}
            summary={(item) => requestSummary(item, t, locale)}
            renderDetail={({ row, decided }) => <RequestDetail item={row} onDecided={decided} />}
            onDecided={() => {
              refresh();
              onChange?.();
            }}
          />
        )}
      </QueueState>
    </>
  );
}

function requestSummary(
  item: QueuedRequest,
  t: TFunction<'admin-events'>,
  locale: string,
): RowSummary {
  const { request, title, venueName, startsAt, timezone } = item;
  const open = request.state === 'REQUESTED';
  const facts = [
    formatPerformanceDateTime(startsAt, timezone, locale),
    venueName,
    request.kind === 'POSTPONE' && request.proposedStartsAt
      ? t('admin-events:schedule_proposedTo', {
          date: formatPerformanceDateTime(request.proposedStartsAt, timezone, locale),
        })
      : null,
  ].filter((fact): fact is string => Boolean(fact));
  return {
    title,
    organization: null,
    kind: t(`schedule_kind_${request.kind}`),
    waitingSince: open ? request.requestedAt : null,
    badge: (
      <Badge tone={open ? 'warning' : request.state === 'ACCEPTED' ? 'success' : 'neutral'}>
        {t(`schedule_state_${request.state}`)}
      </Badge>
    ),
    facts,
  };
}

function RequestDetail({ item, onDecided }: { item: QueuedRequest; onDecided: () => void }) {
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
      organization={null}
      waitingSince={open ? request.requestedAt : null}
      previewTo={`/admin/performance-operations?performance=${request.performanceId}`}
      previewLabel={t('admin-events:schedule_openPerformance')}
      badge={
        <Badge tone={open ? 'warning' : request.state === 'ACCEPTED' ? 'success' : 'neutral'}>
          {t(`schedule_state_${request.state}`)}
        </Badge>
      }
      footer={
        open ? (
          <div className="rv-decision">
            {declining && (
              <Field label={t('admin-events:schedule_declineReason')}>
                <TextArea
                  value={reason}
                  rows={2}
                  maxLength={1000}
                  onChange={(event) => setReason(event.target.value)}
                />
              </Field>
            )}
            <div className="rv-actions">
              {declining ? (
                <>
                  <Button onClick={() => setDeclining(false)}>
                    {t('admin-events:schedule_cancel')}
                  </Button>
                  <Button
                    variant="danger"
                    disabled={busy || !reason.trim()}
                    onClick={() => void decline()}
                  >
                    {t('admin-events:schedule_confirmDecline')}
                  </Button>
                </>
              ) : (
                <Button onClick={() => setDeclining(true)}>
                  {t('admin-events:schedule_decline')}
                </Button>
              )}
              <ButtonLink
                variant="primary"
                to={`/admin/performance-operations?performance=${request.performanceId}&request=${request.id}`}
              >
                {t('admin-events:schedule_open')}
              </ButtonLink>
            </div>
          </div>
        ) : undefined
      }
    >
      <div className="rv-grid">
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
              { label: t('admin-events:schedule_reason'), value: request.reason, wide: true },
            ]}
          />
        </ReviewSection>
      </div>
    </ReviewCard>
  );
}
