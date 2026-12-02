import { isCancel } from 'axios';
import { useCallback, useEffect, useState } from 'react';

/**
 * Minimal data-fetching hook (no library needed for this app's size).
 *
 * `fetcher` must be memoised by the caller (useCallback with the request's
 * inputs as dependencies). A new fetcher identity means "new request".
 *
 * Stale-response protection, in two layers:
 *  1. Every run gets its own AbortController. When the inputs change (or
 *     the component unmounts), the cleanup aborts the previous request, so
 *     Axios cancels the HTTP call.
 *  2. Results are only stored if *that run's* signal is not aborted. A
 *     response that already arrived but belongs to an outdated request is
 *     discarded, so an older, slower search can never overwrite a newer one.
 *
 * Loading state is derived, not set: a stored result is "current" only if
 * it was produced by the current fetcher and retry count. This avoids
 * calling setState synchronously inside the effect.
 */
export type QueryState<T> =
  | { status: 'loading'; data: T | undefined; error: null }
  | { status: 'success'; data: T; error: null }
  | { status: 'error'; data: T | undefined; error: unknown };

interface StoredResult<T> {
  source: unknown;
  attempt: number;
  ok: boolean;
  data?: T;
  error?: unknown;
}

export function useQuery<T>(fetcher: (signal: AbortSignal) => Promise<T>) {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<StoredResult<T> | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetcher(controller.signal).then(
      (data) => {
        if (!controller.signal.aborted) setResult({ source: fetcher, attempt, ok: true, data });
      },
      (error: unknown) => {
        if (controller.signal.aborted || isCancel(error)) return;
        setResult({ source: fetcher, attempt, ok: false, error });
      },
    );
    return () => controller.abort();
  }, [fetcher, attempt]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  const isCurrent = result !== null && result.source === fetcher && result.attempt === attempt;
  // While a new request runs, the last successful data is still offered
  // (`data`), so lists can stay on screen dimmed instead of flashing.
  const previous = result?.ok ? result.data : undefined;

  let state: QueryState<T>;
  if (!isCurrent) state = { status: 'loading', data: previous, error: null };
  else if (result.ok) state = { status: 'success', data: result.data as T, error: null };
  else state = { status: 'error', data: previous, error: result.error };

  return { ...state, retry };
}
