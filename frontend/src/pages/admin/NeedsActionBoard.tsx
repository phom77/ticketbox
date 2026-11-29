import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { getContentRevisionQueue } from '../../api/eventContent';
import { getOperationsReviews } from '../../api/operations';
import { listDisruptionRequests } from '../../api/performanceScheduling';
import { getAdminRefundRequests } from '../../api/refundRequests';
import { getSupportQueue, type SupportQueueKind } from '../../api/supportQueue';
import { numberFormatter } from '../../data/formatters';
import { supportQueueLabels } from './orderSupportKind';
import { formatAge, oldestOf } from './queueAge';
import './NeedsActionBoard.css';

/** Refund requests an organizer left waiting longer than this land on the platform queue. */
export const ESCALATION_DAYS = 3;
const count = numberFormatter();
const supportKinds = Object.keys(supportQueueLabels) as SupportQueueKind[];

type QueueSummary = { count: number; oldest: string | null };
type State = { status: 'loading' } | { status: 'error' } | { status: 'ready'; data: QueueSummary };

function supportLoader(kind: SupportQueueKind) {
  return async (signal: AbortSignal): Promise<QueueSummary> => {
    const page = await getSupportQueue(kind, 0, signal);
    return {
      count: page.totalElements,
      oldest: oldestOf(
        page.content.map((item) => item.updatedAt),
        page.totalElements,
      ),
    };
  };
}

type Queue = {
  id: string;
  title: string;
  to: string;
  load: (signal: AbortSignal) => Promise<QueueSummary>;
};
type Row = { queue: Queue; state: State };

/** Loads every queue independently, so one failure never hides the others. */
function useQueues(queues: Queue[]) {
  const [states, setStates] = useState<Record<string, State>>({});
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    for (const queue of queues) {
      queue
        .load(controller.signal)
        .then((data) => {
          if (!controller.signal.aborted)
            setStates((current) => ({ ...current, [queue.id]: { status: 'ready', data } }));
        })
        .catch(() => {
          if (!controller.signal.aborted)
            setStates((current) => ({ ...current, [queue.id]: { status: 'error' } }));
        });
    }
    return () => controller.abort();
  }, [queues, attempt]);
  const retry = (id: string) => {
    setStates((current) => ({ ...current, [id]: { status: 'loading' } }));
    setAttempt((value) => value + 1);
  };
  return [states, retry] as const;
}

/** The first thing an admin sees: queues that wait for a platform decision lead; empty ones collapse. */
export function NeedsActionBoard() {
  const { t } = useTranslation();
  const releases = useCallback(async (signal: AbortSignal): Promise<QueueSummary> => {
    const page = await getOperationsReviews({ status: 'SUBMITTED', size: 100 }, signal);
    return {
      count: page.totalElements,
      oldest: oldestOf(
        page.content.map((row) => row.submittedAt),
        page.totalElements,
      ),
    };
  }, []);
  const content = useCallback(async (signal: AbortSignal): Promise<QueueSummary> => {
    const page = await getContentRevisionQueue('SUBMITTED', 0, signal);
    return {
      count: page.totalElements,
      oldest: oldestOf(
        page.content.map((row) => row.submittedAt),
        page.totalElements,
      ),
    };
  }, []);
  const schedule = useCallback(async (signal: AbortSignal): Promise<QueueSummary> => {
    const items = await listDisruptionRequests('REQUESTED', signal);
    return {
      count: items.length,
      oldest: oldestOf(
        items.map(({ request }) => request.requestedAt),
        items.length,
      ),
    };
  }, []);
  const refunds = useCallback(async (signal: AbortSignal): Promise<QueueSummary> => {
    const page = await getAdminRefundRequests(
      { statuses: ['REQUESTED'], olderThanDays: ESCALATION_DAYS, page: 0, size: 100 },
      signal,
    );
    return {
      count: page.totalElements,
      oldest: oldestOf(
        page.content.map((row) => row.createdAt),
        page.totalElements,
      ),
    };
  }, []);

  const queues = useMemo<Queue[]>(
    () => [
      {
        id: 'releases',
        title: t('admin:ops_queueReleases'),
        to: '/admin/event-review?state=SUBMITTED',
        load: releases,
      },
      {
        id: 'content',
        title: t('admin:ops_queueContent'),
        to: '/admin/event-review?tab=content',
        load: content,
      },
      {
        id: 'schedule',
        title: t('admin:ops_queueSchedule'),
        to: '/admin/event-review?tab=schedule',
        load: schedule,
      },
      {
        id: 'refunds',
        title: t('admin:ops_queueRefunds', { count: ESCALATION_DAYS }),
        to: `/admin/refund-requests?olderThanDays=${ESCALATION_DAYS}`,
        load: refunds,
      },
      ...supportKinds.map((kind) => ({
        id: `support-${kind}`,
        title: supportQueueLabels[kind],
        to: `/admin/orders?support=${kind}`,
        load: supportLoader(kind),
      })),
    ],
    [t, releases, content, schedule, refunds],
  );
  const [states, retry] = useQueues(queues);
  const rows: Row[] = queues.map((queue) => ({
    queue,
    state: states[queue.id] ?? { status: 'loading' },
  }));
  const waiting = rows.filter(
    (row) => row.state.status === 'ready' && row.state.data.count > 0,
  ) as Array<Row & { state: { status: 'ready'; data: QueueSummary } }>;
  const failed = rows.filter((row) => row.state.status === 'error');
  const loading = rows.filter((row) => row.state.status === 'loading');
  const clear = rows.filter((row) => row.state.status === 'ready' && row.state.data.count === 0);
  const total = waiting.reduce((sum, row) => sum + row.state.data.count, 0);
  const settled = loading.length === 0;

  return (
    <section className="needs-action" aria-labelledby="admin-needs-action">
      <header className="needs-action-header">
        <h2 id="admin-needs-action">{t('admin:ops_needsAction')}</h2>
        {settled && total > 0 ? <span className="ops-count">{count.format(total)}</span> : null}
      </header>
      {waiting.length > 0 ? (
        <ul className="needs-action-list">
          {waiting
            .slice()
            .sort((a, b) => b.state.data.count - a.state.data.count)
            .map(({ queue, state }) => (
              <li key={queue.id} className="needs-action-row" data-attention>
                <Link to={queue.to} aria-label={t('admin:ops_queueOpen', { title: queue.title })}>
                  <span className="needs-action-title">{queue.title}</span>
                  <span className="needs-action-age">
                    {state.data.oldest
                      ? t('admin:ops_queueOldest', { age: formatAge(state.data.oldest) })
                      : t('admin:ops_queueWaiting')}
                  </span>
                  <strong className="needs-action-count">{count.format(state.data.count)}</strong>
                  <ArrowUpRight aria-hidden size={16} />
                </Link>
              </li>
            ))}
        </ul>
      ) : null}
      {failed.length > 0 ? (
        <ul className="needs-action-list">
          {failed.map(({ queue }) => (
            <li key={queue.id} className="needs-action-row">
              <div role="alert">
                <span className="needs-action-title">{queue.title}</span>
                <span className="needs-action-age">{t('operations-dashboard:loadError')}</span>
                <button
                  type="button"
                  className="admin-secondary-action ops-compact"
                  onClick={() => retry(queue.id)}
                >
                  {t('operations-dashboard:retry')}
                </button>
              </div>
            </li>
          ))}
        </ul>
      ) : null}
      {!settled && waiting.length === 0 ? (
        <p className="needs-action-quiet" role="status">
          {t('operations-dashboard:loading')}
        </p>
      ) : null}
      {settled && waiting.length === 0 && failed.length === 0 ? (
        <p className="needs-action-quiet">
          {t('admin:ops_allClear', { queues: clear.map((row) => row.queue.title).join(', ') })}
        </p>
      ) : null}
      {settled && waiting.length > 0 && clear.length > 0 ? (
        <p className="needs-action-quiet">
          {t('admin:ops_alsoClear', { queues: clear.map((row) => row.queue.title).join(', ') })}
        </p>
      ) : null}
    </section>
  );
}
