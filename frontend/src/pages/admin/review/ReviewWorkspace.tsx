import {
  Fragment,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { ArrowLeft } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import { Button } from '../../../components/ui';
import { formatAge } from '../queueAge';
import type { QueueView } from './queueView';
import '../adminReview.css';

/** The summary shown for one queued item in the list; the full submission opens beside or after it. */
export type RowSummary = {
  title: string;
  /** Undefined shows "No organization"; null hides the line, for requests that do not name one. */
  organization?: string | null;
  /** What kind of request this is, for example "Release" or "Postpone request". */
  kind: string;
  waitingSince?: string | null;
  badge: ReactNode;
  /** Short key facts: first performance, venue, ticket types, changed fields. */
  facts: string[];
};

export type DetailResource<D> =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; data: D };

/** Wide enough for the list and the detail side by side; below it the list leads to a detail page. */
const SPLIT_MIN_WIDTH = 880;
/** Details loaded up front so the list can show key facts without opening each item. */
const PREFETCH_LIMIT = 20;

function useSplit(ref: { current: HTMLElement | null }) {
  const [split, setSplit] = useState(true);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element || typeof ResizeObserver === 'undefined') return;
    const measure = () => setSplit(element.clientWidth >= SPLIT_MIN_WIDTH);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref]);
  return split;
}

type Entry<D> = { version: string; value: DetailResource<D> };

/** Loads the detail of the first rows and of the selected one once, and keeps it until the version changes. */
function useRowDetails<R, D>({
  rows,
  selected,
  keyOf,
  versionOf,
  load,
}: {
  rows: R[];
  selected: R | undefined;
  keyOf: (row: R) => string;
  versionOf: (row: R) => string;
  load?: (row: R, signal: AbortSignal) => Promise<D>;
}) {
  const [entries, setEntries] = useState<Map<string, Entry<D>>>(new Map());
  const [attempt, setAttempt] = useState(0);
  const requested = useRef(new Map<string, string>());
  const controller = useRef<AbortController>();
  const loadRef = useRef(load);
  loadRef.current = load;

  useEffect(() => {
    const own = new AbortController();
    controller.current = own;
    requested.current.clear();
    return () => own.abort();
  }, []);

  useEffect(() => {
    const signal = controller.current?.signal;
    const loader = loadRef.current;
    if (!loader || !signal) return;
    const wanted = rows.slice(0, PREFETCH_LIMIT);
    if (selected && !wanted.includes(selected)) wanted.push(selected);
    for (const row of wanted) {
      const key = keyOf(row);
      const version = versionOf(row);
      if (requested.current.get(key) === version) continue;
      requested.current.set(key, version);
      const store = (value: DetailResource<D>) =>
        setEntries((current) => new Map(current).set(key, { version, value }));
      loader(row, signal).then(
        (data) => {
          if (!signal.aborted) store({ status: 'ready', data });
        },
        () => {
          if (!signal.aborted) store({ status: 'error' });
        },
      );
    }
    // keyOf and versionOf are pure functions of the row.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, selected, attempt]);

  function get(row: R): DetailResource<D> {
    if (!loadRef.current) return { status: 'ready', data: undefined as D };
    const entry = entries.get(keyOf(row));
    return entry && entry.version === versionOf(row) ? entry.value : { status: 'loading' };
  }
  function reload(row: R) {
    requested.current.delete(keyOf(row));
    setEntries((current) => {
      const next = new Map(current);
      next.delete(keyOf(row));
      return next;
    });
    setAttempt((value) => value + 1);
  }
  return { get, reload };
}

/**
 * The shared master-detail frame of the review queue: a summary list, and the full submission of the selected
 * item to decide on. The selection lives in the URL (`?item=`). Wide screens show both at once; narrow screens
 * show the list, then the detail with a Back button.
 */
export function ReviewWorkspace<R, D = undefined>({
  rows,
  view,
  rowKey,
  rowVersion,
  load,
  summary,
  renderDetail,
  listLabel,
  onDecided,
}: {
  rows: R[];
  view: QueueView;
  rowKey: (row: R) => string;
  /** Changes when the item was resubmitted, so its detail is loaded again. */
  rowVersion?: (row: R) => string;
  load?: (row: R, signal: AbortSignal) => Promise<D>;
  summary: (row: R, detail: DetailResource<D>) => RowSummary;
  renderDetail: (context: {
    row: R;
    detail: DetailResource<D>;
    reload: () => void;
    /** Call after a decision was saved: selects the next waiting item and refreshes the list. */
    decided: () => void;
  }) => ReactNode;
  listLabel: string;
  onDecided: () => void;
}) {
  const { t } = useTranslation('admin-events');
  const [parameters, setParameters] = useSearchParams();
  const frame = useRef<HTMLDivElement>(null);
  const detailFrame = useRef<HTMLDivElement>(null);
  const listFrame = useRef<HTMLUListElement>(null);
  const pendingFocus = useRef<'detail' | 'list' | null>(null);
  const split = useSplit(frame);
  const version = rowVersion ?? (() => '');

  const requested = parameters.get('item');
  const requestedRow = rows.find((row) => rowKey(row) === requested);
  const selected = requestedRow ?? (split ? rows[0] : undefined);
  const selectedKey = selected ? rowKey(selected) : null;
  const details = useRowDetails({ rows, selected, keyOf: rowKey, versionOf: version, load });

  function select(key: string | null, focus: 'detail' | 'list' | null) {
    pendingFocus.current = focus;
    const search = new URLSearchParams(parameters);
    if (key) search.set('item', key);
    else search.delete('item');
    setParameters(search, { replace: key === null || key === requested });
  }

  useEffect(() => {
    const target = pendingFocus.current;
    if (!target) return;
    pendingFocus.current = null;
    if (target === 'detail')
      detailFrame.current?.querySelector<HTMLElement>('[data-review-heading]')?.focus();
    else
      (
        listFrame.current?.querySelector<HTMLElement>('[aria-current="true"]') ??
        listFrame.current?.querySelector<HTMLElement>('button')
      )?.focus();
  }, [selectedKey, split]);

  function decided() {
    if (selected && view === 'waiting') {
      const index = rows.indexOf(selected);
      const next = rows[index + 1] ?? rows[index - 1];
      if (next && split) select(rowKey(next), 'detail');
      else select(null, 'list');
    }
    onDecided();
  }

  function onKeyDown(event: KeyboardEvent<HTMLUListElement>) {
    const keys = ['ArrowDown', 'ArrowUp', 'Home', 'End'];
    if (!keys.includes(event.key)) return;
    const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('button'));
    const current = buttons.indexOf(document.activeElement as HTMLButtonElement);
    if (current < 0) return;
    event.preventDefault();
    const target =
      event.key === 'Home'
        ? 0
        : event.key === 'End'
          ? buttons.length - 1
          : Math.min(
              buttons.length - 1,
              Math.max(0, current + (event.key === 'ArrowDown' ? 1 : -1)),
            );
    buttons[target]?.focus();
  }

  const showList = split || !selected;
  const showDetail = Boolean(selected);
  return (
    <div ref={frame} className="rv-workspace" data-layout={split ? 'split' : 'stack'}>
      {showList && (
        <section className="rv-master" aria-label={listLabel}>
          <p className="rv-master-count">
            {t('admin-events:review_listCount', { count: rows.length })}
          </p>
          <ul ref={listFrame} className="rv-rows" onKeyDown={onKeyDown}>
            {rows.map((row, index) => {
              const key = rowKey(row);
              const info = summary(row, details.get(row));
              const active = key === selectedKey;
              return (
                <li key={key}>
                  <button
                    type="button"
                    className="rv-row"
                    aria-current={active ? 'true' : undefined}
                    tabIndex={active || (!selectedKey && index === 0) ? 0 : -1}
                    onClick={() => select(key, split ? null : 'detail')}
                  >
                    <span className="rv-row-top">
                      <span className="rv-row-title">{info.title}</span>
                      {info.badge}
                    </span>
                    <span className="rv-row-meta">
                      {[
                        info.organization === null
                          ? null
                          : (info.organization ?? t('admin-events:review_noOrganization')),
                        info.kind,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                    {info.facts.length > 0 && (
                      <span className="rv-row-facts">
                        {info.facts.map((fact) => (
                          <span key={fact}>{fact}</span>
                        ))}
                      </span>
                    )}
                    {info.waitingSince ? (
                      <time className="rv-row-wait" dateTime={info.waitingSince}>
                        {t('admin-events:review_waited', { age: formatAge(info.waitingSince) })}
                      </time>
                    ) : null}
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}
      {showDetail && selected && (
        <div ref={detailFrame} className="rv-detail">
          {!split && (
            <div>
              <Button
                size="sm"
                icon={<ArrowLeft size={15} aria-hidden="true" />}
                onClick={() => select(null, 'list')}
              >
                {t('admin-events:review_back')}
              </Button>
            </div>
          )}
          <Fragment key={rowKey(selected)}>
            {renderDetail({
              row: selected,
              detail: details.get(selected),
              reload: () => details.reload(selected),
              decided,
            })}
          </Fragment>
        </div>
      )}
    </div>
  );
}
