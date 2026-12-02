import { api, type ApiSuccess, type PaginationMeta } from '@/lib/api';
import type {
  AdminAnalytics,
  AdminComplaint,
  AdminComplaintSummary,
  AdminStats,
} from '@/types/admin';
import {
  SORT_OPTIONS,
  type ComplaintCategory,
  type ComplaintStatus,
  type Department,
  type SortKey,
} from '@/types/complaint';
import { localDayEndIso, localDayStartIso } from './dates';

/**
 * Admin endpoints. Every route here is protected on the server by
 * authenticate + authorize('admin'); the UI's route guard only decides
 * what to render.
 */

export interface AdminListParams {
  page: number;
  limit: number;
  q?: string;
  status?: ComplaintStatus;
  category?: ComplaintCategory;
  department?: Department | 'unassigned';
  /** Calendar dates (YYYY-MM-DD) in the admin's own time zone. */
  from?: string;
  to?: string;
  sort: SortKey;
}

export async function listAllComplaints(params: AdminListParams, signal?: AbortSignal) {
  const sort = SORT_OPTIONS[params.sort];
  const res = await api.get<ApiSuccess<{ complaints: AdminComplaintSummary[] }>>('/complaints', {
    signal,
    params: {
      page: params.page,
      limit: params.limit,
      sortBy: sort.sortBy,
      order: sort.order,
      status: params.status,
      category: params.category,
      department: params.department,
      search: params.q?.trim() || undefined,
      // Sent as exact instants (local midnight / local end of day), so
      // "1 March" means 1 March where the admin is, not in UTC.
      from: params.from ? localDayStartIso(params.from) : undefined,
      to: params.to ? localDayEndIso(params.to) : undefined,
    },
  });
  return {
    complaints: res.data.data.complaints,
    meta: res.data.meta as PaginationMeta,
  };
}

export async function getComplaint(complaintId: string, signal?: AbortSignal) {
  const res = await api.get<ApiSuccess<{ complaint: AdminComplaint }>>(
    `/complaints/${encodeURIComponent(complaintId)}`,
    { signal },
  );
  return res.data.data.complaint;
}

export async function updateStatus(
  complaintId: string,
  body: { status: ComplaintStatus; remarks?: string },
) {
  const res = await api.patch<ApiSuccess<{ complaint: AdminComplaint }>>(
    `/complaints/${encodeURIComponent(complaintId)}/status`,
    body,
  );
  return res.data.data.complaint;
}

export async function assignDepartment(complaintId: string, department: Department) {
  const res = await api.patch<ApiSuccess<{ complaint: AdminComplaint }>>(
    `/complaints/${encodeURIComponent(complaintId)}/assign`,
    { department },
  );
  return res.data.data.complaint;
}

export async function updateRemarks(complaintId: string, remarks: string) {
  const res = await api.patch<ApiSuccess<{ complaint: AdminComplaint }>>(
    `/complaints/${encodeURIComponent(complaintId)}/remarks`,
    { remarks },
  );
  return res.data.data.complaint;
}

export async function getStats(signal?: AbortSignal) {
  const res = await api.get<ApiSuccess<{ stats: AdminStats }>>('/admin/stats', { signal });
  return res.data.data.stats;
}

export async function getAnalytics(
  range: { from: string; to: string; tz: string },
  signal?: AbortSignal,
) {
  const res = await api.get<ApiSuccess<{ analytics: AdminAnalytics }>>('/admin/analytics', {
    signal,
    params: range,
  });
  return res.data.data.analytics;
}
