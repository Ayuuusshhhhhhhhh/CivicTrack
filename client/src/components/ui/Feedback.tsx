import { AlertTriangle, RefreshCw, type LucideIcon } from 'lucide-react';
import type { HTMLAttributes, ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { Button } from './Button';

/** Shimmering placeholder block. Decorative: screen readers get the parent's aria-busy. */
export function Skeleton({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      aria-hidden
      className={cn(
        'animate-pulse rounded-md bg-slate-200/70 motion-reduce:animate-none',
        className,
      )}
      {...rest}
    />
  );
}

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description: ReactNode;
  action?: ReactNode;
  className?: string;
}

export function EmptyState({ icon: Icon, title, description, action, className }: EmptyStateProps) {
  return (
    <div className={cn('flex flex-col items-center px-6 py-14 text-center', className)}>
      <span className="relative grid size-14 place-items-center">
        <span className="absolute inset-0 rounded-2xl bg-linear-to-b from-indigo-50 to-teal-50 ring-1 ring-indigo-100" />
        <Icon className="relative size-6 text-indigo-600" aria-hidden />
      </span>
      <h3 className="mt-5 text-[15px] font-semibold text-slate-900">{title}</h3>
      <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-slate-500">{description}</p>
      {action ? <div className="mt-6">{action}</div> : null}
    </div>
  );
}

interface ErrorStateProps {
  title?: string;
  message: string;
  onRetry?: () => void;
  className?: string;
  compact?: boolean;
}

/** Inline error with a working Retry. */
export function ErrorState({
  title = "Couldn't load this",
  message,
  onRetry,
  className,
  compact,
}: ErrorStateProps) {
  return (
    <div
      role="alert"
      className={cn(
        'flex items-start gap-3 rounded-xl bg-rose-50/70 text-sm ring-1 ring-rose-200 ring-inset',
        compact ? 'p-3' : 'p-4',
        className,
      )}
    >
      <AlertTriangle className="mt-0.5 size-4 shrink-0 text-rose-600" aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="font-medium text-rose-900">{title}</p>
        <p className="mt-0.5 text-rose-700">{message}</p>
      </div>
      {onRetry ? (
        <Button
          variant="outline"
          size="sm"
          onClick={onRetry}
          className="h-8 shrink-0 rounded-lg px-3"
          iconRight={<RefreshCw className="size-3.5" aria-hidden />}
        >
          Retry
        </Button>
      ) : null}
    </div>
  );
}
