import { useCallback, useEffect, useId, useState } from 'react';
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

function QueueCard({
  title,
  to,
  load,
}: {
  title: string;
  to: string;
  load: (signal: AbortSignal) => Promise<QueueSummary>;
}) {
  const { t } = useTranslation();
  const titleId = useId();
  const [state, setState] = useState<State>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setState({ status: 'ready', data });
      })
      .catch(() => {
        if (!controller.signal.aborted) setState({ status: 'error' });
      });
    return () => controller.abort();
  }, [load, attempt]);

  const waiting = state.status === 'ready' && state.data.count > 0;
  return (
    <li className="needs-action-card" data-attention={waiting || undefined}>
      <h3 id={titleId}>{title}</h3>
      {state.status === 'loading' && <p role="status">{t('operations-dashboard:loading')}</p>}
      {state.status === 'error' && (
        <>
          <p role="alert">{t('operations-dashboard:loadError')}</p>
          <button
            type="button"
            className="admin-secondary-action ops-compact"
            onClick={() => {
              setState({ status: 'loading' });
              setAttempt((value) => value + 1);
            }}
          >
            {t('operations-dashboard:retry')}
          </button>
        </>
      )}
      {state.status === 'ready' && (
        <>
          <strong aria-labelledby={titleId}>{count.format(state.data.count)}</strong>
          <p>
            {!waiting
              ? t('admin:ops_queueClear')
              : state.data.oldest
                ? t('admin:ops_queueOldest', { age: formatAge(state.data.oldest) })
                : t('admin:ops_queueWaiting')}
          </p>
          <Link to={to} aria-label={t('admin:ops_queueOpen', { title })}>
            {t('admin:ops_queueOpenShort')}
            <ArrowUpRight aria-hidden size={16} />
          </Link>
        </>
      )}
    </li>
  );
}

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

/** The first thing an admin sees: every queue that waits for a platform decision. */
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
  const support = useCallback((kind: SupportQueueKind) => supportLoader(kind), []);

  return (
    <section className="needs-action" aria-labelledby="admin-needs-action">
      <h2 id="admin-needs-action">{t('admin:ops_needsAction')}</h2>
      <p className="operations-dashboard-caption">{t('admin:ops_needsActionHelp')}</p>
      <ul className="needs-action-grid">
        <QueueCard
          title={t('admin:ops_queueReleases')}
          to="/admin/event-review?state=SUBMITTED"
          load={releases}
        />
        <QueueCard
          title={t('admin:ops_queueContent')}
          to="/admin/event-review?tab=content"
          load={content}
        />
        <QueueCard
          title={t('admin:ops_queueSchedule')}
          to="/admin/event-review?tab=schedule"
          load={schedule}
        />
        <QueueCard
          title={t('admin:ops_queueRefunds', { count: ESCALATION_DAYS })}
          to={`/admin/refund-requests?olderThanDays=${ESCALATION_DAYS}`}
          load={refunds}
        />
        {supportKinds.map((kind) => (
          <SupportCard key={kind} kind={kind} loader={support} />
        ))}
      </ul>
    </section>
  );
}

function SupportCard({
  kind,
  loader,
}: {
  kind: SupportQueueKind;
  loader: (kind: SupportQueueKind) => (signal: AbortSignal) => Promise<QueueSummary>;
}) {
  const load = useCallback((signal: AbortSignal) => loader(kind)(signal), [kind, loader]);
  return (
    <QueueCard title={supportQueueLabels[kind]} to={`/admin/orders?support=${kind}`} load={load} />
  );
}
