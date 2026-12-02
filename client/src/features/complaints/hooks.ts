import { AxiosError } from 'axios';
import { useCallback } from 'react';
import { useQuery } from '@/hooks/useQuery';
import type { ComplaintStatus, ListMyComplaintsParams } from '@/types/complaint';
import { getMyComplaint, listMyComplaints } from './complaintApi';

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
 * Overview counts without downloading every complaint: four requests in
 * parallel, each asking for one item and reading `meta.total`, which the
 * server computes with countDocuments on the same filter.
 *  - total:       no status filter (includes rejected complaints)
 *  - pending / in_progress / resolved: status filter
 * allSettled lets one failed count show as unavailable while the others
 * still display.
 */
export function useComplaintStats() {
  const fetcher = useCallback(async (signal: AbortSignal): Promise<ComplaintStats> => {
    const results = await Promise.allSettled(
      STAT_KEYS.map((key) =>
        listMyComplaints({ limit: 1, status: key === 'total' ? undefined : key }, signal),
      ),
    );
    if (signal.aborted) throw new DOMException('Aborted', 'AbortError');
    return Object.fromEntries(
      STAT_KEYS.map((key, i) => {
        const r = results[i]!;
        return [key, r.status === 'fulfilled' ? r.value.meta.total : null];
      }),
    ) as ComplaintStats;
  }, []);
  return useQuery(fetcher);
}

/** Five most recent complaints for the overview. */
export function useRecentComplaints() {
  return useMyComplaints({ limit: 5, sort: 'newest' });
}
