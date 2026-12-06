import { useEffect, useState } from 'react';
import { ApiClientError, isRequestCanceled } from '../../../api/client';

export type Section<T> =
  | { status: 'loading' }
  | { status: 'error'; forbidden: boolean }
  | { status: 'ready'; data: T };

/**
 * Loads one dashboard section on its own, with retry. A failure here never affects the other sections.
 * `load` must be stable (wrap it in useCallback); a new function loads again and shows the loading state.
 */
export function useSection<T>(load: ((signal: AbortSignal) => Promise<T>) | null) {
  const [result, setResult] = useState<Section<T>>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [source, setSource] = useState(() => load);
  if (source !== load) {
    setSource(() => load);
    setResult({ status: 'loading' });
  }
  useEffect(() => {
    if (!load) return;
    const controller = new AbortController();
    load(controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setResult({ status: 'ready', data });
      })
      .catch((failure: unknown) => {
        if (controller.signal.aborted || isRequestCanceled(failure)) return;
        setResult({
          status: 'error',
          forbidden: failure instanceof ApiClientError && failure.status === 403,
        });
      });
    return () => controller.abort();
  }, [load, attempt]);
  const retry = () => {
    setResult({ status: 'loading' });
    setAttempt((value) => value + 1);
  };
  return [result, retry] as const;
}
