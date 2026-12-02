import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/cn';

interface PaginationProps {
  page: number;
  totalPages: number;
  total: number;
  limit: number;
  onPageChange: (page: number) => void;
}

/** Page numbers with ellipses: 1 … 4 5 6 … 12. */
function pageList(page: number, totalPages: number): (number | 'gap')[] {
  if (totalPages <= 7) return Array.from({ length: totalPages }, (_, i) => i + 1);
  const pages = new Set([1, totalPages, page - 1, page, page + 1]);
  const sorted = [...pages].filter((p) => p >= 1 && p <= totalPages).sort((a, b) => a - b);
  const out: (number | 'gap')[] = [];
  sorted.forEach((p, i) => {
    if (i > 0 && p - sorted[i - 1]! > 1) out.push('gap');
    out.push(p);
  });
  return out;
}

export function Pagination({ page, totalPages, total, limit, onPageChange }: PaginationProps) {
  const first = total === 0 ? 0 : (page - 1) * limit + 1;
  const last = Math.min(total, page * limit);
  const button =
    'grid h-9 min-w-9 place-items-center rounded-lg px-2 text-[13px] font-medium transition-colors disabled:pointer-events-none disabled:opacity-40';

  return (
    <nav
      aria-label="Pagination"
      className="flex flex-col items-center justify-between gap-3 border-t border-slate-200/80 px-4 py-3 sm:flex-row md:px-5"
    >
      <p className="text-[13px] text-slate-500">
        Showing{' '}
        <span className="font-medium text-slate-700">
          {first}–{last}
        </span>{' '}
        of <span className="font-medium text-slate-700">{total}</span>
      </p>
      {totalPages > 1 ? (
        <ul className="flex items-center gap-1">
          <li>
            <button
              type="button"
              className={cn(button, 'text-slate-600 hover:bg-slate-100')}
              onClick={() => onPageChange(page - 1)}
              disabled={page <= 1}
              aria-label="Previous page"
            >
              <ChevronLeft className="size-4" aria-hidden />
            </button>
          </li>
          {pageList(page, totalPages).map((p, i) =>
            p === 'gap' ? (
              <li key={`gap-${i}`} aria-hidden className="px-1 text-slate-400">
                …
              </li>
            ) : (
              <li
                key={p}
                className={cn(
                  p !== page &&
                    Math.abs(p - page) > 1 &&
                    p !== 1 &&
                    p !== totalPages &&
                    'max-sm:hidden',
                )}
              >
                <button
                  type="button"
                  onClick={() => onPageChange(p)}
                  aria-current={p === page ? 'page' : undefined}
                  aria-label={`Page ${p}`}
                  className={cn(
                    button,
                    p === page
                      ? 'bg-brand-900 text-white shadow-xs'
                      : 'text-slate-600 hover:bg-slate-100',
                  )}
                >
                  {p}
                </button>
              </li>
            ),
          )}
          <li>
            <button
              type="button"
              className={cn(button, 'text-slate-600 hover:bg-slate-100')}
              onClick={() => onPageChange(page + 1)}
              disabled={page >= totalPages}
              aria-label="Next page"
            >
              <ChevronRight className="size-4" aria-hidden />
            </button>
          </li>
        </ul>
      ) : null}
    </nav>
  );
}
