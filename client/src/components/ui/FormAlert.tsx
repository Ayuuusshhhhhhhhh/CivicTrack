import { AlertTriangle } from 'lucide-react';
import type { ReactNode } from 'react';

/** Form-level error (e.g. wrong password), announced to screen readers. */
export function FormAlert({ children }: { children: ReactNode }) {
  return (
    <div
      role="alert"
      className="animate-slide-up flex items-start gap-3 rounded-xl bg-rose-500/10 px-4 py-3 text-sm text-rose-200 ring-1 ring-rose-400/25 ring-inset"
    >
      <AlertTriangle className="mt-0.5 size-4 shrink-0 text-rose-300" aria-hidden />
      <div>{children}</div>
    </div>
  );
}
