import { useEffect, useRef, useState } from 'react';
import { isRequestCanceled } from '../../api/client';

export type Resource<T> =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; data: T };

/**
 * Loads one piece of an admin page on its own. `key` names what is being loaded: a new key shows the loading
 * state, while the optional `refreshMs` refetch keeps the current data on screen and ignores a failed refresh.
 */
export function useAdminResource<T>(
  load: (signal: AbortSignal) => Promise<T>,
  key: string,
  refreshMs?: number,
) {
  const [state, setState] = useState<{ key: string; value: Resource<T> }>({
    key,
    value: { status: 'loading' },
  });
  const [attempt, setAttempt] = useState(0);
  const [tick, setTick] = useState(0);
  const loadRef = useRef(load);
  loadRef.current = load;

  useEffect(() => {
    if (!refreshMs) return;
    const timer = window.setInterval(() => setTick((value) => value + 1), refreshMs);
    return () => window.clearInterval(timer);
  }, [refreshMs]);

  useEffect(() => {
    const controller = new AbortController();
    loadRef.current(controller.signal).then(
      (data) => {
        if (!controller.signal.aborted) setState({ key, value: { status: 'ready', data } });
      },
      (failure: unknown) => {
        if (controller.signal.aborted || isRequestCanceled(failure)) return;
        setState((current) =>
          current.key === key && current.value.status === 'ready'
            ? current
            : { key, value: { status: 'error' } },
        );
      },
    );
    return () => controller.abort();
  }, [key, attempt, tick]);

  const value: Resource<T> = state.key === key ? state.value : { status: 'loading' };
  const retry = () => {
    setState({ key, value: { status: 'loading' } });
    setAttempt((current) => current + 1);
  };
  /** Fetches again without leaving the current data, for a list that changes after an action. */
  const refresh = () => setTick((current) => current + 1);
  return [value, retry, refresh] as const;
}
