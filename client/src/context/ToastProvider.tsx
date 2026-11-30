import { CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { useCallback, useMemo, useRef, useState, type ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { ToastContext, type ToastApi, type ToastInput } from './toast-context';

interface ToastItem extends Required<Pick<ToastInput, 'title' | 'tone'>> {
  id: number;
  description?: string;
}

const DISMISS_AFTER_MS = 5000;

const icons = {
  success: <CheckCircle2 className="size-5 text-emerald-300" aria-hidden />,
  error: <XCircle className="size-5 text-rose-300" aria-hidden />,
  info: <Info className="size-5 text-teal-300" aria-hidden />,
};

/**
 * Toasts render in a polite live region, so screen readers announce them
 * without moving focus. Each auto-dismisses after 5 s and can be closed.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const nextId = useRef(1);

  const dismiss = useCallback((id: number) => {
    setToasts((current) => current.filter((t) => t.id !== id));
  }, []);

  const show = useCallback(
    ({ title, description, tone = 'info' }: ToastInput) => {
      const id = nextId.current++;
      // Keep at most 3 on screen.
      setToasts((current) => [...current.slice(-2), { id, title, description, tone }]);
      window.setTimeout(() => dismiss(id), DISMISS_AFTER_MS);
    },
    [dismiss],
  );

  const api = useMemo<ToastApi>(() => ({ show }), [show]);

  return (
    <ToastContext value={api}>
      {children}
      <div
        aria-live="polite"
        aria-relevant="additions"
        className="pointer-events-none fixed inset-x-0 bottom-0 z-[100] flex flex-col items-center gap-2 p-4 sm:items-end sm:p-6"
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            role="status"
            className={cn(
              'animate-slide-up bg-ink-800/95 shadow-overlay pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-2xl p-4 text-white ring-1 ring-white/10 backdrop-blur-xl',
            )}
          >
            <span className="mt-px">{icons[toast.tone]}</span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium">{toast.title}</p>
              {toast.description ? (
                <p className="mt-0.5 text-[13px] text-slate-400">{toast.description}</p>
              ) : null}
            </div>
            <button
              type="button"
              onClick={() => dismiss(toast.id)}
              aria-label="Dismiss notification"
              className="-m-1 grid size-7 place-items-center rounded-md text-slate-400 transition-colors hover:bg-white/10 hover:text-white"
            >
              <X className="size-4" aria-hidden />
            </button>
          </div>
        ))}
      </div>
    </ToastContext>
  );
}
