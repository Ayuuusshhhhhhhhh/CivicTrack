import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/cn';

export function Spinner({ className, label = 'Loading' }: { className?: string; label?: string }) {
  return (
    <span role="status" className="inline-flex items-center">
      <Loader2 className={cn('size-5 animate-spin', className)} aria-hidden />
      <span className="sr-only">{label}</span>
    </span>
  );
}

/** Full-screen loader for route-level waits (e.g. restoring the session). */
export function FullPageSpinner({ label = 'Loading' }: { label?: string }) {
  return (
    <div className="bg-ink-950 grid min-h-dvh place-items-center text-teal-300">
      <Spinner className="size-6" label={label} />
    </div>
  );
}
