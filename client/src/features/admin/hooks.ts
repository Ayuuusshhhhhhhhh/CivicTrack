import { AxiosError } from 'axios';
import { useCallback } from 'react';
import { useQuery } from '@/hooks/useQuery';
import {
  getAnalytics,
  getComplaint,
  getStats,
  listAllComplaints,
  type AdminListParams,
} from './adminApi';

export function useAdminStats() {
  return useQuery(useCallback((signal: AbortSignal) => getStats(signal), []));
}

export function useAdminAnalytics(from: string, to: string, tz: string) {
  const fetcher = useCallback(
    (signal: AbortSignal) => getAnalytics({ from, to, tz }, signal),
    [from, to, tz],
  );
  return useQuery(fetcher);
}

export function useAllComplaints(params: AdminListParams) {
  const { page, limit, q, status, category, department, from, to, sort } = params;
  const fetcher = useCallback(
    (signal: AbortSignal) =>
      listAllComplaints({ page, limit, q, status, category, department, from, to, sort }, signal),
    [page, limit, q, status, category, department, from, to, sort],
  );
  return useQuery(fetcher);
}

export function useAdminComplaint(complaintId: string) {
  const fetcher = useCallback(
    (signal: AbortSignal) => getComplaint(complaintId, signal),
    [complaintId],
  );
  const query = useQuery(fetcher);
  const notFound =
    query.status === 'error' &&
    query.error instanceof AxiosError &&
    [404, 422].includes(query.error.response?.status ?? 0);
  return { ...query, notFound };
}
