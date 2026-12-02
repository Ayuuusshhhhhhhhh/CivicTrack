import { AxiosError } from 'axios';
import { useCallback } from 'react';
import { useQuery } from '@/hooks/useQuery';
import type { ComplaintStatus, ListMyComplaintsParams } from '@/types/complaint';
import { getMyComplaint, getMyComplaintStats, listMyComplaints } from './complaintApi';

/** One page of the citizen's complaints. Re-fetches when any parameter changes. */
export function useMyComplaints(params: ListMyComplaintsParams) {
  const { page, limit, status, category, search, sort } = params;
  const fetcher = useCallback(
    (signal: AbortSignal) =>
      listMyComplaints({ page, limit, status, category, search, sort }, signal),
    [page, limit, status, category, search, sort],
  );
  return useQuery(fetcher);
}

/** A single complaint. `notFound` covers both "doesn't exist" and "not yours" (same 404). */
export function useMyComplaint(complaintId: string) {
  const fetcher = useCallback(
    (signal: AbortSignal) => getMyComplaint(complaintId, signal),
    [complaintId],
  );
  const query = useQuery(fetcher);
  const notFound =
    query.status === 'error' &&
    query.error instanceof AxiosError &&
    [404, 422].includes(query.error.response?.status ?? 0);
  return { ...query, notFound };
}

export type StatKey = 'total' | Extract<ComplaintStatus, 'pending' | 'in_progress' | 'resolved'>;
export const STAT_KEYS: StatKey[] = ['total', 'pending', 'in_progress', 'resolved'];

/** Each count is either a real number or null (that request failed). Never a fake 0. */
export type ComplaintStats = Record<StatKey, number | null>;

/**
 * Overview counts from GET /complaints/my/stats: one aggregation on the
 * server instead of the four list requests (limit 1 each) used before
 * Phase 7. If it fails, every count is unavailable (null), never a fake 0.
 */
export function useComplaintStats() {
  const fetcher = useCallback(async (signal: AbortSignal): Promise<ComplaintStats> => {
    const stats = await getMyComplaintStats(signal);
    return {
      total: stats.total,
      pending: stats.byStatus.pending,
      in_progress: stats.byStatus.in_progress,
      resolved: stats.byStatus.resolved,
    };
  }, []);
  return useQuery(fetcher);
}
/** Five most recent complaints for the overview. */
export function useRecentComplaints() {
  return useMyComplaints({ limit: 5, sort: 'newest' });
}
