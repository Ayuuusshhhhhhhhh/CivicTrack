import { useEffect, useState } from 'react';
import { SERVER_WAKE_EVENT } from '@/lib/serverWake';

/**
 * Small floating notice while a request waits for the API to wake up
 * (free hosting tier). Rendered once at the root, over every page.
 */
export function ServerWakeNotice() {
  const [waking, setWaking] = useState(false);
  useEffect(() => {
    const onEvent = (event: Event) =>
      setWaking(Boolean((event as CustomEvent<{ waking: boolean }>).detail?.waking));
    window.addEventListener(SERVER_WAKE_EVENT, onEvent);
    return () => window.removeEventListener(SERVER_WAKE_EVENT, onEvent);
  }, []);
  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-4 z-[60] flex justify-center px-4"
    >
      {waking ? (
        <div className="animate-slide-up bg-ink-900/95 flex max-w-md items-center gap-3 rounded-full px-4 py-2.5 text-[13px] text-slate-200 shadow-lg ring-1 ring-white/10 backdrop-blur">
          <span
            className="size-3.5 shrink-0 animate-spin rounded-full border-2 border-teal-300/30 border-t-teal-300 motion-reduce:animate-none"
            aria-hidden
          />
          <span>Waking up the server. On the free hosting tier this can take up to a minute.</span>
        </div>
      ) : null}
    </div>
  );
}
