import type { AxiosProgressEvent } from 'axios';
import { api, type ApiSuccess, type PaginationMeta } from '@/lib/api';
import {
  SORT_OPTIONS,
  type CitizenComplaint,
  type CitizenComplaintSummary,
  type ComplaintStatus,
  type CreateComplaintPayload,
  type ListMyComplaintsParams,
} from '@/types/complaint';

/**
 * Citizen complaint endpoints (server/src/routes/complaint.routes.ts).
 * Pages and hooks call these instead of using Axios directly, so request
 * shapes live in one place. The JWT is attached by the shared interceptor.
 */

export interface ComplaintPage {
  complaints: CitizenComplaintSummary[];
  meta: PaginationMeta;
}

/** GET /complaints/my — the signed-in citizen's complaints, one page at a time. */
export async function listMyComplaints(
  params: ListMyComplaintsParams,
  signal?: AbortSignal,
): Promise<ComplaintPage> {
  const sort = SORT_OPTIONS[params.sort ?? 'newest'];
  const res = await api.get<ApiSuccess<{ complaints: CitizenComplaintSummary[] }>>(
    '/complaints/my',
    {
      signal,
      params: {
        page: params.page ?? 1,
        limit: params.limit ?? 10,
        sortBy: sort.sortBy,
        order: sort.order,
        // Axios drops undefined values, so unset filters never reach the URL.
        status: params.status,
        category: params.category,
        search: params.search?.trim() || undefined,
      },
    },
  );
  const meta = res.data.meta ?? {
    page: 1,
    limit: params.limit ?? 10,
    total: res.data.data.complaints.length,
    totalPages: 1,
  };
  return { complaints: res.data.data.complaints, meta };
}

/** GET /complaints/my/:id — 404 if it doesn't exist or isn't yours (same response). */
export async function getMyComplaint(
  complaintId: string,
  signal?: AbortSignal,
): Promise<CitizenComplaint> {
  const res = await api.get<ApiSuccess<{ complaint: CitizenComplaint }>>(
    `/complaints/my/${encodeURIComponent(complaintId)}`,
    { signal },
  );
  return res.data.data.complaint;
}

export interface MyComplaintStats {
  total: number;
  byStatus: Record<ComplaintStatus, number>;
}

/** GET /complaints/my/stats: the citizen's own counts, by status. */
export async function getMyComplaintStats(signal?: AbortSignal): Promise<MyComplaintStats> {
  const res = await api.get<ApiSuccess<{ stats: MyComplaintStats }>>('/complaints/my/stats', {
    signal,
  });
  return res.data.data.stats;
}

/**
 * POST /complaints.
 * - Without a photo: JSON body.
 * - With a photo: multipart/form-data, text fields plus one file in "image".
 *   We don't set Content-Type ourselves: the browser must add the multipart
 *   boundary, and Axios lets it when the body is a FormData.
 * Only the five text fields are sent; status, citizen and IDs are set by
 * the server.
 */
export async function createComplaint(
  payload: CreateComplaintPayload,
  image: File | null,
  onUploadProgress?: (fraction: number) => void,
  idempotencyKey?: string,
): Promise<CitizenComplaint> {
  const body = image ? toFormData(payload, image) : payload;
  const res = await api.post<ApiSuccess<{ complaint: CitizenComplaint }>>('/complaints', body, {
    // Same key on a retry = same complaint. The server returns the one it
    // already stored instead of filing a duplicate.
    headers: idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : undefined,
    // Uploads over slow mobile connections need longer than the default 15 s.
    timeout: image ? 120_000 : 30_000,
    onUploadProgress: image
      ? (event: AxiosProgressEvent) => {
          if (event.total) onUploadProgress?.(Math.min(1, event.loaded / event.total));
        }
      : undefined,
  });
  return res.data.data.complaint;
}

function toFormData(payload: CreateComplaintPayload, image: File) {
  const form = new FormData();
  form.append('title', payload.title);
  form.append('description', payload.description);
  form.append('category', payload.category);
  form.append('address', payload.address);
  if (payload.locationDetails) form.append('locationDetails', payload.locationDetails);
  form.append('image', image, image.name);
  return form;
}
