import type { ComplaintStatus } from '@/types/complaint';

/** Chart colours, matching the status badge tokens. */
export const STATUS_COLORS: Record<ComplaintStatus, string> = {
  pending: '#f59e0b',
  in_progress: '#6366f1',
  resolved: '#10b981',
  rejected: '#f43f5e',
};

export const BREAKDOWN_SERIES = [
  { key: 'open', label: 'Open', color: '#6366f1' },
  { key: 'resolved', label: 'Resolved', color: '#10b981' },
  { key: 'rejected', label: 'Rejected', color: '#fda4af' },
] as const;
