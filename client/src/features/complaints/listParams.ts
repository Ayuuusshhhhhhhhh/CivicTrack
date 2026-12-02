import {
  COMPLAINT_CATEGORIES,
  COMPLAINT_STATUSES,
  SORT_OPTIONS,
  type ComplaintCategory,
  type ComplaintStatus,
  type SortKey,
} from '@/types/complaint';

/**
 * My Complaints keeps its whole view in the URL:
 *   /dashboard/complaints?q=pothole&status=pending&category=garbage&sort=oldest&page=2
 * so reload, sharing, and back/forward all restore the same list.
 *
 * Anything invalid in the URL (hand-edited, outdated link) falls back to a
 * default instead of being sent to the API, which would answer 422.
 */
export interface ListView {
  q: string;
  status?: ComplaintStatus;
  category?: ComplaintCategory;
  sort: SortKey;
  page: number;
}

export const PAGE_SIZE = 10;

export function parseListView(params: URLSearchParams): ListView {
  const status = params.get('status');
  const category = params.get('category');
  const sort = params.get('sort');
  const page = Number.parseInt(params.get('page') ?? '', 10);
  return {
    q: (params.get('q') ?? '').slice(0, 100),
    status: COMPLAINT_STATUSES.includes(status as ComplaintStatus)
      ? (status as ComplaintStatus)
      : undefined,
    category: COMPLAINT_CATEGORIES.includes(category as ComplaintCategory)
      ? (category as ComplaintCategory)
      : undefined,
    sort: sort && sort in SORT_OPTIONS ? (sort as SortKey) : 'newest',
    page: Number.isFinite(page) && page >= 1 && page <= 10_000 ? page : 1,
  };
}

/** Back to URL params, omitting defaults so URLs stay short and clean. */
export function toSearchParams(view: ListView): URLSearchParams {
  const params = new URLSearchParams();
  if (view.q.trim()) params.set('q', view.q.trim());
  if (view.status) params.set('status', view.status);
  if (view.category) params.set('category', view.category);
  if (view.sort !== 'newest') params.set('sort', view.sort);
  if (view.page > 1) params.set('page', String(view.page));
  return params;
}

export function hasActiveFilters(view: ListView) {
  return Boolean(view.q.trim() || view.status || view.category);
}
