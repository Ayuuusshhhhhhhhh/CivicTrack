import { ChevronRight, ImageIcon } from 'lucide-react';
import { Link } from 'react-router';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { CategoryIcon } from '@/features/complaints/components/CategoryIcon';
import { cn } from '@/lib/cn';
import { formatDate, formatRelative } from '@/lib/format';
import type { AdminComplaintSummary } from '@/types/admin';
import { CATEGORY_LABELS, DEPARTMENT_LABELS } from '@/types/complaint';

/**
 * Admin list in two presentations (table on lg+, cards below). Each row is
 * a single real link to the management page; `from` keeps the filtered
 * list URL so "Back" returns to it.
 */
interface Props {
  complaints: AdminComplaintSummary[];
  from?: string;
  className?: string;
}

const detailPath = (id: string) => `/admin/complaints/${id}`;

function DepartmentLabel({ complaint }: { complaint: AdminComplaintSummary }) {
  return complaint.assignedDepartment ? (
    <span className="text-slate-700">{DEPARTMENT_LABELS[complaint.assignedDepartment]}</span>
  ) : (
    <span className="inline-flex items-center gap-1.5 text-slate-500">
      <span className="size-1.5 rounded-full border border-dashed border-slate-400" aria-hidden />
      Unassigned
    </span>
  );
}

export function AdminComplaintTable({ complaints, from, className }: Props) {
  return (
    <table className={cn('w-full table-fixed text-left', className)}>
      <thead>
        <tr className="border-b border-slate-200/80 text-[11.5px] font-medium tracking-wide text-slate-500 uppercase">
          <th scope="col" className="py-3 pr-3 pl-5 font-medium">
            Complaint
          </th>
          <th scope="col" className="w-48 px-3 font-medium">
            Citizen
          </th>
          <th scope="col" className="hidden w-48 px-3 font-medium xl:table-cell">
            Department
          </th>
          <th scope="col" className="w-28 px-3 font-medium">
            Submitted
          </th>
          <th scope="col" className="w-32 px-3 font-medium">
            Status
          </th>
          <th scope="col" className="w-9 pr-4">
            <span className="sr-only">Open</span>
          </th>
        </tr>
      </thead>
      <tbody className="divide-y divide-slate-100">
        {complaints.map((c) => (
          <tr key={c.complaintId} className="group relative transition-colors hover:bg-slate-50/80">
            <td className="py-3 pr-3 pl-5">
              <div className="flex items-center gap-3">
                <CategoryIcon category={c.category} />
                <div className="min-w-0">
                  <Link
                    to={detailPath(c.complaintId)}
                    state={{ from }}
                    className="block truncate text-[14px] font-medium text-slate-900 after:absolute after:inset-0 after:content-[''] hover:text-indigo-700 focus-visible:outline-none [&:focus-visible]:after:rounded-lg [&:focus-visible]:after:outline-2 [&:focus-visible]:after:-outline-offset-2 [&:focus-visible]:after:outline-indigo-500"
                  >
                    {c.title}
                  </Link>
                  <p className="mt-0.5 flex items-center gap-1.5 truncate text-[12.5px] text-slate-500">
                    <span className="font-mono text-slate-600">{c.complaintId}</span>
                    <span aria-hidden>·</span>
                    <span className="truncate">{CATEGORY_LABELS[c.category]}</span>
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
            <td className="px-3">
              <p className="truncate text-[13px] text-slate-800">
                {c.citizen?.name ?? 'Deleted account'}
              </p>
              <p className="truncate text-[12px] text-slate-500">{c.citizen?.email ?? '—'}</p>
            </td>
            <td className="hidden truncate px-3 text-[13px] xl:table-cell">
              <DepartmentLabel complaint={c} />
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

export function AdminComplaintCards({ complaints, from, className }: Props) {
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
              <p className="mt-1 truncate text-[12.5px] text-slate-500">
                {c.citizen?.name ?? 'Deleted account'} · <DepartmentLabel complaint={c} />
              </p>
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
