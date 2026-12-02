import { FileSearch, Plus, Search, SlidersHorizontal, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router';
import { PageHeader } from '@/components/app/PageHeader';
import { Button, ButtonLink } from '@/components/ui/Button';
import { EmptyState, ErrorState } from '@/components/ui/Feedback';
import { SelectControl } from '@/components/ui/FormField';
import {
  ComplaintCardList,
  ComplaintListSkeleton,
  ComplaintTable,
} from '@/features/complaints/components/ComplaintListItems';
import { Pagination } from '@/features/complaints/components/Pagination';
import { useMyComplaints } from '@/features/complaints/hooks';
import {
  PAGE_SIZE,
  hasActiveFilters,
  parseListView,
  toSearchParams,
  type ListView,
} from '@/features/complaints/listParams';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useDocumentMeta } from '@/hooks/useDocumentMeta';
import { getErrorMessage } from '@/lib/api';
import { cn } from '@/lib/cn';
import {
  CATEGORY_LABELS,
  COMPLAINT_CATEGORIES,
  COMPLAINT_STATUSES,
  SORT_OPTIONS,
  STATUS_LABELS,
  type SortKey,
} from '@/types/complaint';

export default function MyComplaintsPage() {
  useDocumentMeta('My complaints · CivicTrack', 'light');
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const view = parseListView(searchParams);

  /**
   * Search box: typed text is local state; it's written to the URL (?q=)
   * 300 ms after the user stops typing. If the URL changes from outside
   * (back/forward, "Clear all"), the box follows it. This is React's
   * "adjust state when a prop changes" pattern, done during render.
   */
  const [term, setTerm] = useState(view.q);
  const [syncedQ, setSyncedQ] = useState(view.q);
  if (syncedQ !== view.q) {
    setSyncedQ(view.q);
    setTerm(view.q);
  }
  const debouncedTerm = useDebouncedValue(term, 300);

  /** Update the URL. Filter changes go back to page 1. */
  const navigate = (patch: Partial<ListView>, options: { replace?: boolean } = {}) => {
    const next = { ...view, page: 1, ...patch };
    setSearchParams(toSearchParams(next), { replace: options.replace });
  };

  useEffect(() => {
    if (debouncedTerm.trim() === view.q.trim()) return;
    // Replace, not push: each pause while typing shouldn't add a history entry.
    setSearchParams(toSearchParams({ ...view, q: debouncedTerm, page: 1 }), { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only react to the debounced term
  }, [debouncedTerm]);

  const list = useMyComplaints({
    page: view.page,
    limit: PAGE_SIZE,
    status: view.status,
    category: view.category,
    search: view.q || undefined,
    sort: view.sort,
  });

  // A page number past the end (e.g. ?page=9 when there are 2 pages, or
  // after the results shrink) jumps to the last real page.
  const meta = list.status === 'success' ? list.data.meta : undefined;
  useEffect(() => {
    if (meta && meta.total > 0 && view.page > meta.totalPages) {
      setSearchParams(toSearchParams({ ...view, page: meta.totalPages }), { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs when results arrive
  }, [meta?.total, meta?.totalPages, view.page]);

  const filtered = hasActiveFilters(view);
  const complaints = list.data?.complaints;
  const from = location.pathname + location.search;
  const refreshing = list.status === 'loading' && complaints !== undefined;

  return (
    <div className="space-y-6">
      <PageHeader
        title="My complaints"
        description="Everything you've reported, newest first. Open one to see its full history."
        actions={
          <ButtonLink
            to="/dashboard/report"
            variant="light"
            className="rounded-lg max-lg:hidden"
            iconRight={<Plus className="size-4 text-teal-300" aria-hidden />}
          >
            Report an issue
          </ButtonLink>
        }
      />

      <section
        aria-label="Complaints"
        className="bg-surface shadow-card overflow-hidden rounded-2xl ring-1 ring-slate-200/80"
      >
        {/* Filters */}
        <div className="space-y-3 border-b border-slate-100 p-4 md:px-5" role="search">
          <div className="flex flex-col gap-2.5 xl:flex-row">
            <label className="relative flex-1">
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
                placeholder="Search by title, address or ID (e.g. CIV-2026-000148)"
                className="bg-surface h-10 w-full rounded-lg pr-3 pl-9 text-[13.5px] text-slate-900 shadow-xs ring-1 ring-slate-300/80 transition-shadow ring-inset placeholder:text-slate-400 hover:ring-slate-400/70 focus:ring-indigo-500 focus:outline-none"
              />
            </label>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:flex xl:w-auto">
              <SelectControl
                aria-label="Filter by status"
                value={view.status ?? ''}
                onChange={(e) =>
                  navigate({ status: (e.target.value || undefined) as ListView['status'] })
                }
                className="xl:w-40"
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
                  navigate({ category: (e.target.value || undefined) as ListView['category'] })
                }
                className="xl:w-44"
              >
                <option value="">All categories</option>
                {COMPLAINT_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {CATEGORY_LABELS[c]}
                  </option>
                ))}
              </SelectControl>
              <SelectControl
                aria-label="Sort"
                value={view.sort}
                onChange={(e) => navigate({ sort: e.target.value as SortKey })}
                className="xl:w-44"
                wrapperClassName="col-span-2 sm:col-span-1"
              >
                {(Object.keys(SORT_OPTIONS) as SortKey[]).map((key) => (
                  <option key={key} value={key}>
                    {SORT_OPTIONS[key].label}
                  </option>
                ))}
              </SelectControl>
            </div>
          </div>

          {filtered ? (
            <div className="flex flex-wrap items-center gap-2" aria-label="Active filters">
              <SlidersHorizontal className="size-3.5 text-slate-400" aria-hidden />
              {view.q ? (
                <FilterChip
                  label={`“${view.q}”`}
                  onRemove={() => navigate({ q: '' })}
                  name="search"
                />
              ) : null}
              {view.status ? (
                <FilterChip
                  label={STATUS_LABELS[view.status]}
                  onRemove={() => navigate({ status: undefined })}
                  name="status filter"
                />
              ) : null}
              {view.category ? (
                <FilterChip
                  label={CATEGORY_LABELS[view.category]}
                  onRemove={() => navigate({ category: undefined })}
                  name="category filter"
                />
              ) : null}
              <button
                type="button"
                onClick={() => navigate({ q: '', status: undefined, category: undefined })}
                className="ml-1 rounded-md px-1.5 py-0.5 text-[12.5px] font-medium text-indigo-700 hover:bg-indigo-50"
              >
                Clear all
              </button>
            </div>
          ) : null}
        </div>

        {/* Results */}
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
                title="Couldn't load your complaints"
                message={getErrorMessage(list.error)}
                onRetry={list.retry}
              />
            </div>
          ) : !complaints ? (
            <ComplaintListSkeleton rows={6} />
          ) : complaints.length === 0 && list.status !== 'loading' ? (
            filtered ? (
              <EmptyState
                icon={FileSearch}
                title="No complaints match these filters"
                description="Try a different search term, or clear the filters to see all your complaints."
                action={
                  <Button
                    variant="outline"
                    className="rounded-lg"
                    onClick={() => navigate({ q: '', status: undefined, category: undefined })}
                  >
                    Clear filters
                  </Button>
                }
              />
            ) : (
              <EmptyState
                icon={FileSearch}
                title="No complaints yet"
                description="When you report an issue, it will appear here with its tracking ID and status."
                action={
                  <ButtonLink to="/dashboard/report" variant="light" className="rounded-lg">
                    Report your first issue
                  </ButtonLink>
                }
              />
            )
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
              <ComplaintTable complaints={complaints} from={from} className="hidden md:table" />
              <ComplaintCardList complaints={complaints} from={from} className="md:hidden" />
              {list.data ? (
                <Pagination
                  page={list.data.meta.page}
                  totalPages={list.data.meta.totalPages}
                  total={list.data.meta.total}
                  limit={list.data.meta.limit}
                  onPageChange={(page) => {
                    setSearchParams(toSearchParams({ ...view, page }));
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

function FilterChip({
  label,
  name,
  onRemove,
}: {
  label: string;
  name: string;
  onRemove: () => void;
}) {
  return (
    <span className="inline-flex h-7 items-center gap-1 rounded-full bg-indigo-50 pr-1 pl-2.5 text-[12.5px] font-medium text-indigo-800 ring-1 ring-indigo-100 ring-inset">
      <span className="max-w-48 truncate">{label}</span>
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
