import { CalendarRange, FileSearch, Search, SlidersHorizontal, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router';
import { PageHeader } from '@/components/app/PageHeader';
import { Button } from '@/components/ui/Button';
import { EmptyState, ErrorState } from '@/components/ui/Feedback';
import { SelectControl } from '@/components/ui/FormField';
import {
  ADMIN_PAGE_SIZE,
  hasActiveAdminFilters,
  parseAdminListView,
  toAdminSearchParams,
  type AdminListView,
} from '@/features/admin/adminListParams';
import {
  AdminComplaintCards,
  AdminComplaintTable,
} from '@/features/admin/components/AdminComplaintList';
import { formatYmdLong, todayYmd } from '@/features/admin/dates';
import { useAllComplaints } from '@/features/admin/hooks';
import { ComplaintListSkeleton } from '@/features/complaints/components/ComplaintListItems';
import { Pagination } from '@/features/complaints/components/Pagination';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useDocumentMeta } from '@/hooks/useDocumentMeta';
import { getErrorMessage } from '@/lib/api';
import { cn } from '@/lib/cn';
import {
  CATEGORY_LABELS,
  COMPLAINT_CATEGORIES,
  COMPLAINT_STATUSES,
  DEPARTMENTS,
  DEPARTMENT_LABELS,
  SORT_OPTIONS,
  STATUS_LABELS,
  type SortKey,
} from '@/types/complaint';

/**
 * Every complaint from every citizen. The whole view lives in the URL
 * (search, status, category, department, date range, sort, page), so it
 * survives reloads, can be shared, and Back/Forward step through filters.
 * Pagination is server-side: one page of 15 per request.
 */
export default function AdminComplaintsPage() {
  useDocumentMeta('Complaints · CivicTrack admin', 'light');
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const view = parseAdminListView(searchParams);

  // Search box follows the URL (back/forward) and writes to it after 300 ms.
  const [term, setTerm] = useState(view.q);
  const [syncedQ, setSyncedQ] = useState(view.q);
  if (syncedQ !== view.q) {
    setSyncedQ(view.q);
    setTerm(view.q);
  }
  const debouncedTerm = useDebouncedValue(term, 300);

  const navigate = (patch: Partial<AdminListView>, options: { replace?: boolean } = {}) => {
    setSearchParams(toAdminSearchParams({ ...view, page: 1, ...patch }), {
      replace: options.replace,
    });
  };

  useEffect(() => {
    if (debouncedTerm.trim() === view.q.trim()) return;
    setSearchParams(toAdminSearchParams({ ...view, q: debouncedTerm, page: 1 }), { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only react to the debounced term
  }, [debouncedTerm]);

  const list = useAllComplaints({
    page: view.page,
    limit: ADMIN_PAGE_SIZE,
    q: view.q || undefined,
    status: view.status,
    category: view.category,
    department: view.department,
    from: view.from,
    to: view.to,
    sort: view.sort,
  });

  const meta = list.status === 'success' ? list.data.meta : undefined;
  useEffect(() => {
    if (meta && meta.total > 0 && view.page > meta.totalPages) {
      setSearchParams(toAdminSearchParams({ ...view, page: meta.totalPages }), { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs when results arrive
  }, [meta?.total, meta?.totalPages, view.page]);

  const filtered = hasActiveAdminFilters(view);
  const complaints = list.data?.complaints;
  const from = location.pathname + location.search;
  const refreshing = list.status === 'loading' && complaints !== undefined;
  const clearAll = () =>
    navigate({
      q: '',
      status: undefined,
      category: undefined,
      department: undefined,
      from: undefined,
      to: undefined,
    });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Complaints"
        description="Search, filter and open any complaint to update its status, department and remarks."
      />

      <section
        aria-label="Complaints"
        className="bg-surface shadow-card overflow-hidden rounded-2xl ring-1 ring-slate-200/80"
      >
        <div className="space-y-3 border-b border-slate-100 p-4 md:px-5" role="search">
          <label className="relative block">
            <span className="sr-only">Search complaints</span>
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400"
              aria-hidden
            />
            <input
              type="search"
              value={term}
              onChange={(e) => setTerm(e.target.value)}
              maxLength={100}
              placeholder="Search by complaint ID, title or address"
              className="bg-surface h-10 w-full rounded-lg pr-3 pl-9 text-[13.5px] text-slate-900 shadow-xs ring-1 ring-slate-300/80 transition-shadow ring-inset placeholder:text-slate-400 hover:ring-slate-400/70 focus:ring-indigo-500 focus:outline-none"
            />
          </label>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <SelectControl
              aria-label="Filter by status"
              value={view.status ?? ''}
              onChange={(e) =>
                navigate({ status: (e.target.value || undefined) as AdminListView['status'] })
              }
            >
              <option value="">All statuses</option>
              {COMPLAINT_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {STATUS_LABELS[s]}
                </option>
              ))}
            </SelectControl>
            <SelectControl
              aria-label="Filter by category"
              value={view.category ?? ''}
              onChange={(e) =>
                navigate({ category: (e.target.value || undefined) as AdminListView['category'] })
              }
            >
              <option value="">All categories</option>
              {COMPLAINT_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {CATEGORY_LABELS[c]}
                </option>
              ))}
            </SelectControl>
            <SelectControl
              aria-label="Filter by department"
              value={view.department ?? ''}
              onChange={(e) =>
                navigate({
                  department: (e.target.value || undefined) as AdminListView['department'],
                })
              }
            >
              <option value="">All departments</option>
              <option value="unassigned">Unassigned</option>
              {DEPARTMENTS.map((d) => (
                <option key={d} value={d}>
                  {DEPARTMENT_LABELS[d]}
                </option>
              ))}
            </SelectControl>
            <SelectControl
              aria-label="Sort"
              value={view.sort}
              onChange={(e) => navigate({ sort: e.target.value as SortKey })}
            >
              {(Object.keys(SORT_OPTIONS) as SortKey[]).map((key) => (
                <option key={key} value={key}>
                  {SORT_OPTIONS[key].label}
                </option>
              ))}
            </SelectControl>
          </div>

          <fieldset className="flex flex-wrap items-center gap-2.5">
            <legend className="sr-only">Submitted between</legend>
            <span className="flex items-center gap-1.5 text-[12.5px] text-slate-500">
              <CalendarRange className="size-3.5" aria-hidden /> Submitted
            </span>
            <DateInput
              label="From date"
              value={view.from}
              max={view.to ?? todayYmd()}
              onChange={(from) => navigate({ from })}
            />
            <span className="text-[12.5px] text-slate-500" aria-hidden>
              to
            </span>
            <DateInput
              label="To date"
              value={view.to}
              min={view.from}
              max={todayYmd()}
              onChange={(to) => navigate({ to })}
            />
          </fieldset>

          {filtered ? (
            <div className="flex flex-wrap items-center gap-2" aria-label="Active filters">
              <SlidersHorizontal className="size-3.5 text-slate-400" aria-hidden />
              {view.q ? (
                <Chip label={`“${view.q}”`} name="search" onRemove={() => navigate({ q: '' })} />
              ) : null}
              {view.status ? (
                <Chip
                  label={STATUS_LABELS[view.status]}
                  name="status filter"
                  onRemove={() => navigate({ status: undefined })}
                />
              ) : null}
              {view.category ? (
                <Chip
                  label={CATEGORY_LABELS[view.category]}
                  name="category filter"
                  onRemove={() => navigate({ category: undefined })}
                />
              ) : null}
              {view.department ? (
                <Chip
                  label={
                    view.department === 'unassigned'
                      ? 'Unassigned'
                      : DEPARTMENT_LABELS[view.department]
                  }
                  name="department filter"
                  onRemove={() => navigate({ department: undefined })}
                />
              ) : null}
              {view.from || view.to ? (
                <Chip
                  label={`${view.from ? formatYmdLong(view.from) : 'Any time'} – ${view.to ? formatYmdLong(view.to) : 'today'}`}
                  name="date range"
                  onRemove={() => navigate({ from: undefined, to: undefined })}
                />
              ) : null}
              <button
                type="button"
                onClick={clearAll}
                className="ml-1 rounded-md px-1.5 py-0.5 text-[12.5px] font-medium text-indigo-700 hover:bg-indigo-50"
              >
                Clear all
              </button>
            </div>
          ) : null}
        </div>

        <div
          aria-busy={list.status === 'loading'}
          className={cn('transition-opacity duration-200', refreshing && 'opacity-60')}
        >
          <p className="sr-only" aria-live="polite">
            {list.status === 'success'
              ? `${list.data.meta.total} complaint${list.data.meta.total === 1 ? '' : 's'} found`
              : ''}
          </p>
          {list.status === 'error' && !complaints ? (
            <div className="p-4 md:p-5">
              <ErrorState
                title="Couldn't load complaints"
                message={getErrorMessage(list.error)}
                onRetry={list.retry}
              />
            </div>
          ) : !complaints ? (
            <ComplaintListSkeleton rows={8} />
          ) : complaints.length === 0 && list.status !== 'loading' ? (
            <EmptyState
              icon={FileSearch}
              title={filtered ? 'No complaints match these filters' : 'No complaints yet'}
              description={
                filtered
                  ? 'Try a different search or widen the filters.'
                  : 'Complaints submitted by citizens will appear here.'
              }
              action={
                filtered ? (
                  <Button variant="outline" className="rounded-lg" onClick={clearAll}>
                    Clear filters
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <>
              {list.status === 'error' ? (
                <div className="border-b border-slate-100 p-3 md:px-5">
                  <ErrorState
                    compact
                    title="Couldn't refresh"
                    message={`${getErrorMessage(list.error)} Showing the last results.`}
                    onRetry={list.retry}
                  />
                </div>
              ) : null}
              <AdminComplaintTable
                complaints={complaints}
                from={from}
                className="hidden lg:table"
              />
              <AdminComplaintCards complaints={complaints} from={from} className="lg:hidden" />
              {list.data ? (
                <Pagination
                  page={list.data.meta.page}
                  totalPages={list.data.meta.totalPages}
                  total={list.data.meta.total}
                  limit={list.data.meta.limit}
                  onPageChange={(page) => {
                    setSearchParams(toAdminSearchParams({ ...view, page }));
                    window.scrollTo({ top: 0 });
                  }}
                />
              ) : null}
            </>
          )}
        </div>
      </section>
    </div>
  );
}

function DateInput({
  label,
  value,
  min,
  max,
  onChange,
}: {
  label: string;
  value?: string;
  min?: string;
  max?: string;
  onChange: (value: string | undefined) => void;
}) {
  return (
    <label className="relative">
      <span className="sr-only">{label}</span>
      <input
        type="date"
        value={value ?? ''}
        min={min}
        max={max}
        onChange={(e) => onChange(e.target.value || undefined)}
        className="bg-surface h-9 rounded-lg px-2.5 text-[13px] text-slate-700 shadow-xs ring-1 ring-slate-300/80 ring-inset hover:ring-slate-400/70 focus:ring-indigo-500 focus:outline-none"
      />
    </label>
  );
}

function Chip({ label, name, onRemove }: { label: string; name: string; onRemove: () => void }) {
  return (
    <span className="inline-flex h-7 items-center gap-1 rounded-full bg-indigo-50 pr-1 pl-2.5 text-[12.5px] font-medium text-indigo-800 ring-1 ring-indigo-100 ring-inset">
      <span className="max-w-56 truncate">{label}</span>
      <button
        type="button"
        onClick={onRemove}
        aria-label={`Remove ${name}`}
        className="grid size-5 place-items-center rounded-full text-indigo-500 transition-colors hover:bg-indigo-100 hover:text-indigo-800"
      >
        <X className="size-3" aria-hidden />
      </button>
    </span>
  );
}
