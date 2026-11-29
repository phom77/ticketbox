import { useEffect, useMemo, useState } from 'react';
import { ArrowUpRight, CheckCircle2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { numberFormatter } from '../../data/formatters';
import { AdminSection } from '../../components/admin/AdminSection';
import { supportQueueLabels } from './orderSupportKind';
import { formatAge } from './queueAge';
import {
  loadContent,
  loadRefunds,
  loadReleases,
  loadSchedule,
  supportKinds,
  supportLoader,
  type QueueSummary,
} from './queueSummaries';
import './adminEvents.css';

const count = numberFormatter();
const REFRESH_MS = 60_000;
type State = { status: 'loading' } | { status: 'error' } | { status: 'ready'; data: QueueSummary };

type Queue = {
  id: string;
  title: (summary?: QueueSummary) => string;
  to: (summary?: QueueSummary) => string;
  load: (signal: AbortSignal) => Promise<QueueSummary>;
};

/**
 * Loads every queue independently, so one failure never hides the others, and refreshes them quietly:
 * a refresh keeps the cards on screen and a failed refresh keeps the last numbers.
 */
function useQueues(queues: Queue[]) {
  const [states, setStates] = useState<Record<string, State>>({});
  const [attempt, setAttempt] = useState(0);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => setTick((value) => value + 1), REFRESH_MS);
    return () => window.clearInterval(timer);
  }, []);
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
            setStates((current) =>
              current[queue.id]?.status === 'ready'
                ? current
                : { ...current, [queue.id]: { status: 'error' } },
            );
        });
    }
    return () => controller.abort();
  }, [queues, attempt, tick]);
  const retry = (id: string) => {
    setStates((current) => ({ ...current, [id]: { status: 'loading' } }));
    setAttempt((value) => value + 1);
  };
  return [states, retry] as const;
}

/** Only queues that wait for a platform decision show up, each as a card with its count and oldest age. */
export function NeedsActionBoard() {
  const { t } = useTranslation('admin-events');
  const queues = useMemo<Queue[]>(
    () => [
      {
        id: 'releases',
        title: () => t('admin-events:needs_releases'),
        to: () => '/admin/event-review',
        load: loadReleases,
      },
      {
        id: 'content',
        title: () => t('admin-events:needs_content'),
        to: () => '/admin/event-review?tab=content',
        load: loadContent,
      },
      {
        id: 'schedule',
        title: () => t('admin-events:needs_schedule'),
        to: () => '/admin/event-review?tab=schedule',
        load: loadSchedule,
      },
      {
        id: 'refunds',
        title: (summary) => t('admin-events:needs_refunds', { count: summary?.days ?? 0 }),
        to: (summary) => `/admin/refund-requests?olderThanDays=${summary?.days ?? 0}`,
        load: loadRefunds,
      },
      ...supportKinds.map((kind) => ({
        id: `support-${kind}`,
        title: () => supportQueueLabels[kind],
        to: () => `/admin/orders?support=${kind}`,
        load: supportLoader(kind),
      })),
    ],
    [t],
  );
  const [states, retry] = useQueues(queues);
  const rows = queues.map((queue) => ({
    queue,
    state: states[queue.id] ?? ({ status: 'loading' } as State),
  }));
  const waiting = rows
    .flatMap(({ queue, state }) =>
      state.status === 'ready' && state.data.count > 0 ? [{ queue, summary: state.data }] : [],
    )
    .sort((a, b) => b.summary.count - a.summary.count);
  const failed = rows.filter(({ state }) => state.status === 'error');
  const loading = rows.some(({ state }) => state.status === 'loading');

  return (
    <AdminSection title={t('admin-events:needs_title')}>
      {waiting.length > 0 && (
        <ul className="admin-needs-list">
          {waiting.map(({ queue, summary }) => (
            <li key={queue.id}>
              <Link
                className="admin-needs-card"
                to={queue.to(summary)}
                aria-label={t('admin-events:needs_open', { title: queue.title(summary) })}
              >
                <strong className="admin-needs-count">{count.format(summary.count)}</strong>
                <span className="admin-needs-title">{queue.title(summary)}</span>
                <span className="admin-needs-age">
                  {summary.oldest
                    ? t('admin-events:needs_oldest', { age: formatAge(summary.oldest) })
                    : t('admin-events:needs_waiting')}
                </span>
                <ArrowUpRight aria-hidden size={16} className="admin-needs-arrow" />
              </Link>
            </li>
          ))}
        </ul>
      )}
      {failed.map(({ queue }) => (
        <div key={queue.id} className="adm-inline-error">
          <p role="alert">{t('admin-events:needs_error', { title: queue.title() })}</p>
          <button
            type="button"
            className="admin-secondary-action ops-compact"
            onClick={() => retry(queue.id)}
          >
            {t('admin-events:state_retry')}
          </button>
        </div>
      ))}
      {loading && waiting.length === 0 && failed.length === 0 && (
        <p className="adm-muted" role="status">
          {t('admin-events:state_loading')}
        </p>
      )}
      {!loading && waiting.length === 0 && failed.length === 0 && (
        <p className="admin-needs-clear">
          <CheckCircle2 aria-hidden size={18} />
          {t('admin-events:needs_clear')}
        </p>
      )}
    </AdminSection>
  );
}
