import {
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  CheckCircle2,
  CircleDot,
  Clock3,
  Inbox,
  Layers,
  Percent,
  XCircle,
  type LucideIcon,
} from 'lucide-react';
import { Link } from 'react-router';
import { PageHeader } from '@/components/app/PageHeader';
import { ButtonLink } from '@/components/ui/Button';
import { ErrorState, Skeleton } from '@/components/ui/Feedback';
import { useAuth } from '@/context/auth-context';
import { AdminComplaintCards } from '@/features/admin/components/AdminComplaintList';
import { Sparkline } from '@/features/admin/components/Sparkline';
import { addDaysYmd, browserTimeZone, formatYmdShort, todayYmd } from '@/features/admin/dates';
import { useAdminAnalytics, useAdminStats, useAllComplaints } from '@/features/admin/hooks';
import { ComplaintListSkeleton } from '@/features/complaints/components/ComplaintListItems';
import { useDocumentMeta } from '@/hooks/useDocumentMeta';
import { getErrorMessage } from '@/lib/api';
import { cn } from '@/lib/cn';
import { firstName } from '@/lib/format';
import type { AdminStats } from '@/types/admin';

interface Kpi {
  key: string;
  label: string;
  icon: LucideIcon;
  accent: string;
  value: (s: AdminStats) => string;
  /** Where the card links. Resolution rate has no list to open. */
  href?: string;
  hint?: (s: AdminStats) => string;
}

const KPIS: Kpi[] = [
  {
    key: 'total',
    label: 'Total complaints',
    icon: Layers,
    accent: 'text-brand-900 bg-brand-50 ring-brand-100',
    value: (s) => String(s.total),
    href: '/admin/complaints',
    hint: (s) => `${s.open} open`,
  },
  {
    key: 'pending',
    label: 'Pending',
    icon: Clock3,
    accent: 'text-status-pending bg-status-pending-bg ring-amber-100',
    value: (s) => String(s.byStatus.pending),
    href: '/admin/complaints?status=pending&sort=oldest',
    hint: (s) => `${s.unassignedOpen} open & unassigned`,
  },
  {
    key: 'in_progress',
    label: 'In progress',
    icon: CircleDot,
    accent: 'text-status-progress bg-status-progress-bg ring-indigo-100',
    value: (s) => String(s.byStatus.in_progress),
    href: '/admin/complaints?status=in_progress',
  },
  {
    key: 'resolved',
    label: 'Resolved',
    icon: CheckCircle2,
    accent: 'text-status-resolved bg-status-resolved-bg ring-emerald-100',
    value: (s) => String(s.byStatus.resolved),
    href: '/admin/complaints?status=resolved',
  },
  {
    key: 'rejected',
    label: 'Rejected',
    icon: XCircle,
    accent: 'text-status-rejected bg-status-rejected-bg ring-rose-100',
    value: (s) => String(s.byStatus.rejected),
    href: '/admin/complaints?status=rejected',
  },
  {
    key: 'rate',
    label: 'Resolution rate',
    icon: Percent,
    accent: 'text-teal-700 bg-teal-50 ring-teal-100',
    value: (s) =>
      s.resolutionRate === null ? 'N/A' : `${Math.round(s.resolutionRate * 1000) / 10}%`,
    hint: () => 'of all complaints',
  },
];

export default function AdminOverview() {
  useDocumentMeta('Admin overview · CivicTrack', 'light');
  const { user } = useAuth();
  const stats = useAdminStats();

  const tz = browserTimeZone();
  const to = todayYmd();
  const trend = useAdminAnalytics(addDaysYmd(to, -13), to, tz);

  const queue = useAllComplaints({ page: 1, limit: 5, status: 'pending', sort: 'oldest' });
  const recent = useAllComplaints({ page: 1, limit: 5, sort: 'updated' });

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow={<p className="text-[13px] font-medium text-indigo-600">Administration</p>}
        title={`Good to see you, ${user ? firstName(user.name) : 'admin'}`}
        description="Every complaint across the city, its status and the teams working on it."
        actions={
          <ButtonLink
            to="/admin/analytics"
            variant="outline"
            className="rounded-lg max-lg:hidden"
            iconRight={<BarChart3 className="size-4" aria-hidden />}
          >
            View analytics
          </ButtonLink>
        }
      />

      <section aria-labelledby="kpi-title">
        <h2 id="kpi-title" className="sr-only">
          Complaint statistics
        </h2>
        <ul className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
          {KPIS.map((kpi, i) => (
            <li
              key={kpi.key}
              className="animate-slide-up"
              style={{ animationDelay: `${40 + i * 40}ms` }}
            >
              <KpiCard
                kpi={kpi}
                stats={stats.data}
                loading={stats.status === 'loading' && !stats.data}
              />
            </li>
          ))}
        </ul>
        {stats.status === 'error' ? (
          <ErrorState
            className="mt-3"
            compact
            title="Couldn't load statistics"
            message={getErrorMessage(stats.error)}
            onRetry={stats.retry}
          />
        ) : null}
      </section>

      <section
        aria-labelledby="trend-title"
        className="bg-surface shadow-card rounded-2xl p-5 ring-1 ring-slate-200/80"
      >
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 id="trend-title" className="text-[14.5px] font-semibold text-slate-900">
              Submissions, last 14 days
            </h2>
            <p className="mt-0.5 text-[12.5px] text-slate-500">
              {trend.data
                ? `${trend.data.totals.submitted} complaints submitted · ${tz}`
                : 'Daily count of new complaints'}
            </p>
          </div>
          <Link
            to="/admin/analytics"
            className="inline-flex items-center gap-1 text-[13px] font-medium text-indigo-700 hover:text-indigo-800"
          >
            Full analytics <ArrowRight className="size-3.5" aria-hidden />
          </Link>
        </div>
        <div className="mt-4">
          {trend.status === 'error' && !trend.data ? (
            <ErrorState compact message={getErrorMessage(trend.error)} onRetry={trend.retry} />
          ) : trend.data ? (
            <>
              <Sparkline data={trend.data.trend} height={120} />
              <div className="mt-1.5 flex justify-between text-[11.5px] text-slate-500" aria-hidden>
                <span>{formatYmdShort(trend.data.range.from)}</span>
                <span>Today</span>
              </div>
              <p className="sr-only">
                Daily submissions: {trend.data.trend.map((t) => `${t.date}: ${t.count}`).join(', ')}
                .
              </p>
            </>
          ) : (
            <Skeleton className="h-[120px] w-full rounded-lg" />
          )}
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <ListPanel
          title="Waiting longest"
          description="Oldest pending complaints first"
          icon={Inbox}
          href="/admin/complaints?status=pending&sort=oldest"
          query={queue}
          empty="No pending complaints. The queue is clear."
        />
        <ListPanel
          title="Recently updated"
          description="Latest activity across all complaints"
          icon={CircleDot}
          href="/admin/complaints?sort=updated"
          query={recent}
          empty="No complaints yet."
        />
      </div>
    </div>
  );
}

function KpiCard({ kpi, stats, loading }: { kpi: Kpi; stats?: AdminStats; loading: boolean }) {
  const Icon = kpi.icon;
  const body = (
    <>
      <div className="flex items-center justify-between">
        <span
          className={cn('grid size-8 place-items-center rounded-lg ring-1 ring-inset', kpi.accent)}
        >
          <Icon className="size-4" aria-hidden />
        </span>
        {kpi.href ? (
          <ArrowUpRight
            className="size-4 text-slate-300 transition-[transform,color] duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-slate-500"
            aria-hidden
          />
        ) : null}
      </div>
      <div className="mt-4">
        {loading || !stats ? (
          <>
            <Skeleton className="h-8 w-14" />
            <span className="sr-only">Loading</span>
          </>
        ) : (
          <p
            className="text-[1.75rem] leading-none font-semibold tracking-[-0.03em] text-slate-900 tabular-nums"
            data-kpi={kpi.key}
          >
            {kpi.value(stats)}
          </p>
        )}
        <p className="mt-2 text-[13px] font-medium text-slate-600">{kpi.label}</p>
        {stats && kpi.hint ? (
          <p className="mt-0.5 truncate text-[12px] text-slate-500">{kpi.hint(stats)}</p>
        ) : null}
        {kpi.href ? <span className="sr-only">. View these complaints</span> : null}
      </div>
    </>
  );
  const className =
    'group flex h-full flex-col rounded-2xl bg-surface p-4 shadow-card ring-1 ring-slate-200/80 transition-[box-shadow,transform] duration-300 ease-(--ease-out-soft)';

  if (!kpi.href) {
    return <div className={className}>{body}</div>;
  }
  return (
    <Link
      to={kpi.href}
      className={cn(className, 'hover:shadow-elevated hover:-translate-y-0.5')}
      // Accessible name = visible text + "View these complaints" (WCAG 2.5.3).
      data-kpi-card={kpi.key}
    >
      {body}
    </Link>
  );
}

function ListPanel({
  title,
  description,
  icon: Icon,
  href,
  query,
  empty,
}: {
  title: string;
  description: string;
  icon: LucideIcon;
  href: string;
  query: ReturnType<typeof useAllComplaints>;
  empty: string;
}) {
  const complaints = query.data?.complaints;
  const headingId = `panel-${title.replace(/\s+/g, '-').toLowerCase()}`;
  return (
    <section
      aria-labelledby={headingId}
      className="bg-surface shadow-card overflow-hidden rounded-2xl ring-1 ring-slate-200/80"
    >
      <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-4 py-3.5 md:px-5">
        <div className="flex items-center gap-2.5">
          <Icon className="size-4 text-slate-400" aria-hidden />
          <div>
            <h2 id={headingId} className="text-[14px] font-semibold text-slate-900">
              {title}
            </h2>
            <p className="text-[12px] text-slate-500">{description}</p>
          </div>
        </div>
        <Link
          to={href}
          className="inline-flex shrink-0 items-center gap-1 text-[13px] font-medium text-indigo-700 hover:text-indigo-800"
        >
          View all <ArrowRight className="size-3.5" aria-hidden />
        </Link>
      </div>
      <div aria-busy={query.status === 'loading'}>
        {query.status === 'error' && !complaints ? (
          <div className="p-4">
            <ErrorState message={getErrorMessage(query.error)} onRetry={query.retry} />
          </div>
        ) : !complaints ? (
          <ComplaintListSkeleton rows={4} />
        ) : complaints.length === 0 ? (
          <p className="px-5 py-10 text-center text-sm text-slate-500">{empty}</p>
        ) : (
          <AdminComplaintCards complaints={complaints} from="/admin" />
        )}
      </div>
    </section>
  );
}
