import { ChevronRight, ImageIcon } from 'lucide-react';
import { Link } from 'react-router';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { cn } from '@/lib/cn';
import { formatDate, formatRelative } from '@/lib/format';
import { CATEGORY_LABELS, type CitizenComplaintSummary } from '@/types/complaint';
import { CategoryIcon } from './CategoryIcon';

/**
 * Two presentations of the same list:
 *  - ComplaintTable for wide screens (md+)
 *  - ComplaintCardList for phones
 * Each row/card is one real link to the detail page, so it works with
 * keyboard, middle-click and screen readers. `from` (the list URL incl.
 * filters) is passed in router state so "Back" returns to the same view.
 */
interface ListProps {
  complaints: CitizenComplaintSummary[];
  from?: string;
  className?: string;
}

const detailPath = (id: string) => `/dashboard/complaints/${id}`;

export function ComplaintTable({ complaints, from, className }: ListProps) {
  return (
    <table className={cn('w-full table-fixed text-left', className)}>
      <thead>
        <tr className="border-b border-slate-200/80 text-[11.5px] font-medium tracking-wide text-slate-500 uppercase">
          <th scope="col" className="py-3 pr-3 pl-5 font-medium">
            Complaint
          </th>
          <th scope="col" className="hidden w-40 px-3 font-medium xl:table-cell">
            Category
          </th>
          <th scope="col" className="w-32 px-3 font-medium">
            Submitted
          </th>
          <th scope="col" className="w-36 px-3 font-medium">
            Status
          </th>
          <th scope="col" className="w-10 pr-4">
            <span className="sr-only">Open</span>
          </th>
        </tr>
      </thead>
      <tbody className="divide-y divide-slate-100">
        {complaints.map((c) => (
          <tr key={c.complaintId} className="group relative transition-colors hover:bg-slate-50/80">
            <td className="py-3.5 pr-3 pl-5">
              <div className="flex items-center gap-3">
                <CategoryIcon category={c.category} />
                <div className="min-w-0">
                  {/* The link covers the whole row (after: pseudo-element). */}
                  <Link
                    to={detailPath(c.complaintId)}
                    state={{ from }}
                    className="block truncate text-[14px] font-medium text-slate-900 group-focus-within:text-indigo-700 after:absolute after:inset-0 after:content-[''] hover:text-indigo-700 focus-visible:outline-none [&:focus-visible]:after:rounded-lg [&:focus-visible]:after:outline-2 [&:focus-visible]:after:-outline-offset-2 [&:focus-visible]:after:outline-indigo-500"
                  >
                    {c.title}
                  </Link>
                  <p className="mt-0.5 flex items-center gap-1.5 truncate text-[12.5px] text-slate-500">
                    <span className="font-mono text-slate-600">{c.complaintId}</span>
                    <span aria-hidden>·</span>
                    <span className="truncate">{c.address}</span>
                    {c.imageUrl ? (
                      <ImageIcon
                        className="size-3.5 shrink-0 text-slate-400"
                        aria-label="Has photo"
                      />
                    ) : null}
                  </p>
                </div>
              </div>
            </td>
            <td className="hidden px-3 text-[13px] text-slate-600 xl:table-cell">
              {CATEGORY_LABELS[c.category]}
            </td>
            <td className="px-3 text-[13px] text-slate-600">
              <time dateTime={c.createdAt} title={formatRelative(c.createdAt)}>
                {formatDate(c.createdAt)}
              </time>
            </td>
            <td className="px-3">
              <StatusBadge status={c.status} />
            </td>
            <td className="pr-4">
              <ChevronRight
                className="size-4 text-slate-300 transition-[transform,color] group-hover:translate-x-0.5 group-hover:text-slate-500"
                aria-hidden
              />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function ComplaintCardList({ complaints, from, className }: ListProps) {
  return (
    <ul className={cn('divide-y divide-slate-100', className)}>
      {complaints.map((c) => (
        <li key={c.complaintId}>
          <Link
            to={detailPath(c.complaintId)}
            state={{ from }}
            className="flex gap-3 px-4 py-4 transition-colors hover:bg-slate-50 focus-visible:-outline-offset-2 active:bg-slate-100/70"
          >
            <CategoryIcon category={c.category} />
            <div className="min-w-0 flex-1">
              <div className="flex items-start justify-between gap-3">
                <p className="line-clamp-2 text-[14px] leading-snug font-medium text-slate-900">
                  {c.title}
                </p>
                <ChevronRight className="mt-0.5 size-4 shrink-0 text-slate-300" aria-hidden />
              </div>
              <p className="mt-1 truncate text-[12.5px] text-slate-500">{c.address}</p>
              <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1.5">
                <StatusBadge status={c.status} />
                <span className="font-mono text-[11.5px] text-slate-500">{c.complaintId}</span>
                <time dateTime={c.createdAt} className="text-[12px] text-slate-500">
                  {formatDate(c.createdAt)}
                </time>
              </div>
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** Loading placeholder shaped like the list. */
export function ComplaintListSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <ul className="divide-y divide-slate-100" aria-hidden>
      {Array.from({ length: rows }, (_, i) => (
        <li key={i} className="flex items-center gap-3 px-4 py-4 md:px-5">
          <div className="size-9 shrink-0 animate-pulse rounded-lg bg-slate-200/70 motion-reduce:animate-none" />
          <div className="flex-1 space-y-2">
            <div className="h-3.5 w-2/3 max-w-sm animate-pulse rounded bg-slate-200/70 motion-reduce:animate-none" />
            <div className="h-3 w-1/2 max-w-xs animate-pulse rounded bg-slate-200/50 motion-reduce:animate-none" />
          </div>
          <div className="hidden h-5 w-20 animate-pulse rounded-full bg-slate-200/60 motion-reduce:animate-none sm:block" />
        </li>
      ))}
    </ul>
  );
}
