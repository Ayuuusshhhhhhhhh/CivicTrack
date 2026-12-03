/**
 * Cold-start handling for the free Render tier, which spins the API down
 * after 15 idle minutes and takes about a minute to start again.
 *
 * Before the first API request, `whenAwake()` polls GET /api/health until
 * the API itself answers (a JSON body, even a 503 "degraded" one). Render's
 * own "starting" page or a connection held during start-up don't count.
 * Requests wait for this, so a login or a complaint is never sent to a
 * server that isn't there yet, and normal request timeouts only start once
 * it is. After one success it's a no-op for the rest of the session.
 *
 * Nothing here blocks rendering: the landing page shows immediately, and
 * the wake-up ping it starts is silent. The "Waking up the server" notice
 * appears only while a request the user is waiting for is held up.
 */

export const SERVER_WAKE_EVENT = 'civictrack:server-wake';

export interface WakerOptions {
  /** One health check: true once the API itself answered. */
  probe: () => Promise<boolean>;
  /** Give up after this long and let requests fail normally. */
  maxWaitMs?: number;
  retryDelayMs?: number;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
}

export function createWaker({
  probe,
  maxWaitMs = 100_000,
  retryDelayMs = 2_000,
  sleep = (ms) => new Promise((r) => setTimeout(r, ms)),
  now = () => Date.now(),
}: WakerOptions) {
  let settled = false;
  let pending: Promise<void> | null = null;

  async function poll() {
    const started = now();
    while (now() - started < maxWaitMs) {
      if (await probe().catch(() => false)) return;
      await sleep(retryDelayMs);
    }
  }

  return {
    get settled() {
      return settled;
    },
    /** Resolves once the API answers, or after `maxWaitMs` (never rejects). */
    whenAwake(): Promise<void> {
      if (settled) return Promise.resolve();
      pending ??= poll().finally(() => {
        // Even after giving up, don't hold later requests again: they'll
        // fail on their own and show the usual "can't reach" message.
        settled = true;
        pending = null;
      });
      return pending;
    },
    /** A real API response arrived: the server is up. */
    markAwake() {
      settled = true;
    },
  };
}

/** Tell the UI whether a user-initiated request is waiting for the wake-up. */
export function announceWaking(waking: boolean) {
  window.dispatchEvent(new CustomEvent(SERVER_WAKE_EVENT, { detail: { waking } }));
}
