import { AlertTriangle } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

/** Form-level error (e.g. wrong password), announced to screen readers. */
export function FormAlert({
  children,
  tone = 'dark',
}: {
  children: ReactNode;
  tone?: 'dark' | 'light';
}) {
  return (
    <div
      role="alert"
      className={cn(
        'animate-slide-up flex items-start gap-3 rounded-xl px-4 py-3 text-sm ring-1 ring-inset',
        tone === 'dark'
          ? 'bg-rose-500/10 text-rose-200 ring-rose-400/25'
          : 'bg-rose-50 text-rose-800 ring-rose-200',
      )}
    >
      <AlertTriangle
        className={cn(
          'mt-0.5 size-4 shrink-0',
          tone === 'dark' ? 'text-rose-300' : 'text-rose-600',
        )}
        aria-hidden
      />
      <div>{children}</div>
    </div>
  );
}
