import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useQuery } from './useQuery';

/** A request whose result the test decides, and which records aborts. */
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('useQuery', () => {
  it('goes loading -> success', async () => {
    const d = deferred<string>();
    const fetcher = () => d.promise;
    const { result } = renderHook(() => useQuery(fetcher));
    expect(result.current.status).toBe('loading');
    await act(async () => d.resolve('done'));
    expect(result.current).toMatchObject({ status: 'success', data: 'done' });
  });

  it('never lets an older, slower response overwrite a newer one', async () => {
    const slow = deferred<string>();
    const fast = deferred<string>();
    const signals: AbortSignal[] = [];
    const slowFetcher = (s: AbortSignal) => (signals.push(s), slow.promise);
    const fastFetcher = (s: AbortSignal) => (signals.push(s), fast.promise);

    const { result, rerender } = renderHook(({ f }) => useQuery(f), {
      initialProps: { f: slowFetcher },
    });
    rerender({ f: fastFetcher }); // inputs changed: the first request is now outdated
    expect(signals[0]!.aborted).toBe(true);

    await act(async () => fast.resolve('new'));
    await act(async () => slow.resolve('old')); // arrives late
    expect(result.current.data).toBe('new');
  });

  it('keeps the last good data while refreshing; an error replaces it', async () => {
    const first = deferred<number[]>();
    const second = deferred<number[]>();
    const f1 = () => first.promise;
    const f2 = () => second.promise;
    const { result, rerender } = renderHook(({ f }) => useQuery(f), { initialProps: { f: f1 } });
    await act(async () => first.resolve([1, 2]));
    rerender({ f: f2 });
    expect(result.current).toMatchObject({ status: 'loading', data: [1, 2] });
    await act(async () => second.reject(new Error('offline')));
    expect(result.current.status).toBe('error');
    // Pages then show their error state with a Retry button.
    expect(result.current.error).toBeInstanceOf(Error);
  });

  it('retry() runs the same request again', async () => {
    let calls = 0;
    const fetcher = async () => {
      calls += 1;
      if (calls === 1) throw new Error('first fails');
      return 'ok';
    };
    const { result } = renderHook(() => useQuery(fetcher));
    await waitFor(() => expect(result.current.status).toBe('error'));
    act(() => result.current.retry());
    await waitFor(() => expect(result.current).toMatchObject({ status: 'success', data: 'ok' }));
    expect(calls).toBe(2);
  });

  it('aborts the request on unmount', () => {
    let signal: AbortSignal | undefined;
    const fetcher = (s: AbortSignal) => ((signal = s), new Promise<never>(() => undefined));
    const { unmount } = renderHook(() => useQuery(fetcher));
    unmount();
    expect(signal?.aborted).toBe(true);
  });
});
