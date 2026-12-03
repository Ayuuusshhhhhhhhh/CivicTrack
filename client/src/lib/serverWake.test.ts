import { describe, expect, it, vi } from 'vitest';
import { createWaker } from './serverWake';

/** A fake clock so "a minute of polling" runs instantly. */
function clock() {
  let t = 0;
  return {
    now: () => t,
    sleep: async (ms: number) => {
      t += ms;
    },
  };
}

describe('createWaker', () => {
  it('polls until the API answers, then never waits again', async () => {
    const c = clock();
    const answers = [false, false, false, true];
    const probe = vi.fn(async () => answers.shift() ?? true);
    const waker = createWaker({ probe, ...c });
    await waker.whenAwake();
    expect(probe).toHaveBeenCalledTimes(4);
    expect(waker.settled).toBe(true);
    await waker.whenAwake();
    expect(probe).toHaveBeenCalledTimes(4);
  });

  it('shares one poll between requests waiting at the same time', async () => {
    const c = clock();
    const probe = vi.fn(async () => probe.mock.calls.length >= 3);
    const waker = createWaker({ probe, ...c });
    await Promise.all([waker.whenAwake(), waker.whenAwake(), waker.whenAwake()]);
    expect(probe).toHaveBeenCalledTimes(3);
  });

  it('treats network errors as "not yet" and gives up after maxWaitMs without throwing', async () => {
    const c = clock();
    const probe = vi.fn(async () => {
      throw new Error('ECONNREFUSED');
    });
    const waker = createWaker({ probe, maxWaitMs: 10_000, retryDelayMs: 2_000, ...c });
    await expect(waker.whenAwake()).resolves.toBeUndefined();
    expect(probe).toHaveBeenCalledTimes(5);
    expect(waker.settled).toBe(true); // later requests fail normally instead of waiting again
  });

  it('skips polling once a real response has arrived', async () => {
    const probe = vi.fn(async () => true);
    const waker = createWaker({ probe });
    waker.markAwake();
    await waker.whenAwake();
    expect(probe).not.toHaveBeenCalled();
  });
});
