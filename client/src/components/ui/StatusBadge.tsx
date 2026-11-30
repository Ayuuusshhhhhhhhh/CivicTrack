import { cn } from '@/lib/cn';
import { STATUS_LABELS, type ComplaintStatus } from '@/types/complaint';

/**
 * Complaint status pill. Two tones:
 *  - light: product app (uses the Phase 1 status tokens, AA contrast)
 *  - dark:  marketing mockups on dark backgrounds
 */
const light: Record<ComplaintStatus, string> = {
  pending: 'bg-status-pending-bg text-status-pending ring-amber-200',
  in_progress: 'bg-status-progress-bg text-status-progress ring-indigo-200',
  resolved: 'bg-status-resolved-bg text-status-resolved ring-emerald-200',
  rejected: 'bg-status-rejected-bg text-status-rejected ring-rose-200',
};

const dark: Record<ComplaintStatus, string> = {
  pending: 'bg-amber-400/10 text-amber-300 ring-amber-400/25',
  in_progress: 'bg-indigo-400/10 text-indigo-300 ring-indigo-400/25',
  resolved: 'bg-emerald-400/10 text-emerald-300 ring-emerald-400/25',
  rejected: 'bg-rose-400/10 text-rose-300 ring-rose-400/25',
};

const dots: Record<ComplaintStatus, string> = {
  pending: 'bg-amber-400',
  in_progress: 'bg-indigo-400',
  resolved: 'bg-emerald-400',
  rejected: 'bg-rose-400',
};

interface StatusBadgeProps {
  status: ComplaintStatus;
  tone?: 'light' | 'dark';
  className?: string;
}

export function StatusBadge({ status, tone = 'light', className }: StatusBadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ring-1 ring-inset',
        tone === 'light' ? light[status] : dark[status],
        className,
      )}
    >
      <span className={cn('size-1.5 rounded-full', dots[status])} aria-hidden />
      {STATUS_LABELS[status]}
    </span>
  );
}
