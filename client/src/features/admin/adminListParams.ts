import { parseListView, toSearchParams, type ListView } from '@/features/complaints/listParams';
import { DEPARTMENTS, type Department } from '@/types/complaint';
import { isYmd } from './dates';

/**
 * Admin complaint list view = the citizen list view (q, status, category,
 * sort, page) plus department and a date range, all kept in the URL.
 *   /admin/complaints?department=unassigned&from=2026-03-01&to=2026-03-31
 */
export interface AdminListView extends ListView {
  department?: Department | 'unassigned';
  from?: string;
  to?: string;
}

export const ADMIN_PAGE_SIZE = 15;

export function parseAdminListView(params: URLSearchParams): AdminListView {
  const department = params.get('department');
  const from = params.get('from');
  const to = params.get('to');
  const view: AdminListView = {
    ...parseListView(params),
    department:
      department === 'unassigned' || DEPARTMENTS.includes(department as Department)
        ? (department as AdminListView['department'])
        : undefined,
    from: isYmd(from) ? from : undefined,
    to: isYmd(to) ? to : undefined,
  };
  // An inverted range in a hand-edited URL is dropped rather than sent (the API would 422).
  if (view.from && view.to && view.from > view.to) view.to = undefined;
  return view;
}

export function toAdminSearchParams(view: AdminListView): URLSearchParams {
  const params = toSearchParams(view);
  if (view.department) params.set('department', view.department);
  if (view.from) params.set('from', view.from);
  if (view.to) params.set('to', view.to);
  return params;
}

export function hasActiveAdminFilters(view: AdminListView) {
  return Boolean(
    view.q.trim() || view.status || view.category || view.department || view.from || view.to,
  );
}
