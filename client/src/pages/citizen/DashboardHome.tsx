import {
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  CircleDot,
  Clock3,
  FileText,
  Inbox,
  Layers,
  Plus,
  type LucideIcon,
} from 'lucide-react';
import { Link } from 'react-router';
import { PageHeader } from '@/components/app/PageHeader';
import { ButtonLink } from '@/components/ui/Button';
import { ErrorState, Skeleton } from '@/components/ui/Feedback';
import { useAuth } from '@/context/auth-context';
import {
  ComplaintCardList,
  ComplaintListSkeleton,
} from '@/features/complaints/components/ComplaintListItems';
import {
  STAT_KEYS,
  useComplaintStats,
  useRecentComplaints,
  type StatKey,
} from '@/features/complaints/hooks';
import { useDocumentMeta } from '@/hooks/useDocumentMeta';
import { getErrorMessage } from '@/lib/api';
import { cn } from '@/lib/cn';
import { firstName } from '@/lib/format';

const STAT_META: Record<
  StatKey,
  { label: string; icon: LucideIcon; href: string; accent: string; bar: string }
> = {
  total: {
    label: 'Total complaints',
    icon: Layers,
    href: '/dashboard/complaints',
    accent: 'text-brand-900 bg-brand-50 ring-brand-100',
    bar: 'bg-brand-900',
  },
  pending: {
    label: 'Pending',
    icon: Clock3,
    href: '/dashboard/complaints?status=pending',
    accent: 'text-status-pending bg-status-pending-bg ring-amber-100',
    bar: 'bg-amber-500',
  },
  in_progress: {
    label: 'In progress',
    icon: CircleDot,
    href: '/dashboard/complaints?status=in_progress',
    accent: 'text-status-progress bg-status-progress-bg ring-indigo-100',
    bar: 'bg-indigo-500',
  },
  resolved: {
    label: 'Resolved',
    icon: CheckCircle2,
    href: '/dashboard/complaints?status=resolved',
    accent: 'text-status-resolved bg-status-resolved-bg ring-emerald-100',
    bar: 'bg-emerald-500',
  },
};

function greeting(date = new Date()) {
  const hour = date.getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export default function DashboardHome() {
  useDocumentMeta('Overview · CivicTrack', 'light');
  const { user } = useAuth();
  const stats = useComplaintStats();
  const recent = useRecentComplaints();

  const total = stats.data?.total;
  const isNewUser = stats.status === 'success' && total === 0;

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow={<p className="text-[13px] font-medium text-indigo-600">{greeting()}</p>}
        title={`Welcome${isNewUser ? '' : ' back'}, ${user ? firstName(user.name) : 'there'}`}
        description="Report problems in your neighbourhood and follow each one until it's resolved."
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

      <section aria-labelledby="stats-title">
        <h2 id="stats-title" className="sr-only">
          Your complaints at a glance
        </h2>
        <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {STAT_KEYS.map((key, i) => (
            <li
              key={key}
              className="animate-slide-up"
              style={{ animationDelay: `${60 + i * 50}ms` }}
            >
              <StatCard
                statKey={key}
                // A failed request with nothing to fall back on: every
                // count is unavailable (dash), never a misleading 0.
                value={stats.status === 'error' && !stats.data ? null : stats.data?.[key]}
                loading={stats.status === 'loading' && !stats.data}
                total={total}
              />
            </li>
          ))}
        </ul>
        {stats.status === 'error' ? (
          <ErrorState
            className="mt-3"
            compact
            title="Couldn't load your counts"
            message={getErrorMessage(stats.error)}
            onRetry={stats.retry}
          />
        ) : null}
      </section>

      {isNewUser ? (
        <FirstReportGuide />
      ) : (
        <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
          <RecentComplaints recent={recent} />
          <QuickActions />
        </div>
      )}
    </div>
  );
}

function StatCard({
  statKey,
  value,
  loading,
  total,
}: {
  statKey: StatKey;
  value: number | null | undefined;
  loading: boolean;
  total: number | null | undefined;
}) {
  const meta = STAT_META[statKey];
  const Icon = meta.icon;
  const unavailable = !loading && value === null;
  // Share of all complaints, only when both numbers are real.
  const share =
    statKey !== 'total' && typeof value === 'number' && typeof total === 'number' && total > 0
      ? value / total
      : null;

  return (
    <Link
      to={meta.href}
      className="group bg-surface shadow-card hover:shadow-elevated flex h-full flex-col rounded-2xl p-4 ring-1 ring-slate-200/80 transition-[box-shadow,transform] duration-300 ease-(--ease-out-soft) hover:-translate-y-0.5 sm:p-5"
      // The accessible name is the visible text ("3 Pending") plus the
      // screen-reader-only words below (WCAG 2.5.3, label in name).
      // data-* attributes give tests a stable hook.
      data-stat={statKey}
      data-value={loading ? 'loading' : unavailable ? 'unavailable' : String(value ?? '')}
    >
      <div className="flex items-center justify-between">
        <span
          className={cn('grid size-8 place-items-center rounded-lg ring-1 ring-inset', meta.accent)}
        >
          <Icon className="size-4" aria-hidden />
        </span>
        <ArrowUpRight
          className="size-4 text-slate-300 transition-[transform,color] duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-slate-500"
          aria-hidden
        />
      </div>
      <div className="mt-4">
        {loading ? (
          <>
            <Skeleton className="h-8 w-12" />
            <span className="sr-only">Loading</span>
          </>
        ) : (
          <p
            className={cn(
              'text-[1.9rem] leading-none font-semibold tracking-[-0.03em] tabular-nums',
              unavailable ? 'text-slate-300' : 'text-slate-900',
            )}
          >
            {unavailable ? (
              <>
                <span aria-hidden>—</span>
                <span className="sr-only">Unavailable:</span>
              </>
            ) : (
              value
            )}
          </p>
        )}
        <p className="mt-2 text-[13px] text-slate-500">{meta.label}</p>
        <span className="sr-only">. View these complaints</span>
      </div>
      <div className="mt-4 h-1 overflow-hidden rounded-full bg-slate-100" aria-hidden>
        {share !== null ? (
          <div
            className={cn('h-full rounded-full transition-[width] duration-700', meta.bar)}
            style={{ width: `${Math.max(share * 100, share > 0 ? 6 : 0)}%` }}
          />
        ) : statKey === 'total' && typeof value === 'number' && value > 0 ? (
          <div className={cn('h-full w-full rounded-full', meta.bar)} />
        ) : null}
      </div>
    </Link>
  );
}

function RecentComplaints({ recent }: { recent: ReturnType<typeof useRecentComplaints> }) {
  const complaints = recent.data?.complaints;
  return (
    <section
      aria-labelledby="recent-title"
      className="bg-surface shadow-card overflow-hidden rounded-2xl ring-1 ring-slate-200/80"
    >
      <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3.5 md:px-5">
        <h2 id="recent-title" className="text-[14.5px] font-semibold text-slate-900">
          Recent complaints
        </h2>
        <Link
          to="/dashboard/complaints"
          className="inline-flex items-center gap-1 rounded-md text-[13px] font-medium text-indigo-700 hover:text-indigo-800"
        >
          View all <ArrowRight className="size-3.5" aria-hidden />
        </Link>
      </div>
      <div aria-busy={recent.status === 'loading'} aria-live="polite">
        {recent.status === 'error' && !complaints ? (
          <div className="p-4">
            <ErrorState message={getErrorMessage(recent.error)} onRetry={recent.retry} />
          </div>
        ) : !complaints ? (
          <ComplaintListSkeleton rows={4} />
        ) : complaints.length === 0 ? (
          <p className="px-5 py-10 text-center text-sm text-slate-500">No complaints yet.</p>
        ) : (
          <ComplaintCardList complaints={complaints} from="/dashboard" />
        )}
      </div>
    </section>
  );
}

function QuickActions() {
  const actions = [
    {
      to: '/dashboard/report',
      icon: Plus,
      title: 'Report an issue',
      body: 'Photo, address and a short description.',
    },
    {
      to: '/dashboard/complaints',
      icon: FileText,
      title: 'All my complaints',
      body: 'Search, filter and open the full history.',
    },
    {
      to: '/dashboard/complaints?status=rejected',
      icon: Inbox,
      title: 'Rejected complaints',
      body: 'See closed reports and the reasons given.',
    },
  ];
  return (
    <aside aria-labelledby="actions-title" className="space-y-3">
      <h2 id="actions-title" className="px-1 text-[13px] font-semibold text-slate-900">
        Quick actions
      </h2>
      <ul className="space-y-2">
        {actions.map(({ to, icon: Icon, title, body }) => (
          <li key={to}>
            <Link
              to={to}
              className="group bg-surface hover:shadow-card flex items-center gap-3 rounded-xl p-3.5 ring-1 ring-slate-200/80 transition-[box-shadow,background-color] duration-200 hover:ring-slate-300"
            >
              <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-slate-50 text-slate-600 ring-1 ring-slate-200 transition-colors group-hover:bg-indigo-50 group-hover:text-indigo-700 group-hover:ring-indigo-100">
                <Icon className="size-4" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[13.5px] font-medium text-slate-900">{title}</span>
                <span className="block truncate text-[12.5px] text-slate-500">{body}</span>
              </span>
              <ArrowRight
                className="size-4 shrink-0 text-slate-300 transition-transform group-hover:translate-x-0.5"
                aria-hidden
              />
            </Link>
          </li>
        ))}
      </ul>
    </aside>
  );
}

/** Shown when the server confirms the citizen has zero complaints. */
function FirstReportGuide() {
  const steps = [
    {
      icon: Plus,
      title: 'Report',
      body: 'Pick a category, add the address and, if you can, a photo.',
    },
    {
      icon: FileText,
      title: 'Get a tracking ID',
      body: 'Every report receives a unique ID the moment you submit it.',
    },
    {
      icon: CheckCircle2,
      title: 'Follow it to resolution',
      body: 'See each status change and any remarks from the municipal team.',
    },
  ];
  return (
    <section
      aria-labelledby="first-title"
      className="bg-surface shadow-card relative overflow-hidden rounded-2xl ring-1 ring-slate-200/80"
    >
      <div
        aria-hidden
        className="absolute -top-24 -right-24 size-72 rounded-full bg-linear-to-br from-teal-100/70 to-indigo-100/50 blur-3xl"
      />
      <div className="relative grid gap-8 p-6 sm:p-8 lg:grid-cols-[1fr_1.1fr] lg:items-center">
        <div>
          <p className="text-[12px] font-semibold tracking-[0.1em] text-teal-700 uppercase">
            Get started
          </p>
          <h2
            id="first-title"
            className="text-brand-950 mt-2 text-xl font-semibold tracking-[-0.02em] text-balance sm:text-2xl"
          >
            You haven't reported anything yet
          </h2>
          <p className="mt-2 max-w-md text-[14.5px] leading-relaxed text-slate-500">
            Spotted a pothole, a broken streetlight or overflowing garbage? Report it in about a
            minute, and everything you submit will appear here.
          </p>
          <ButtonLink
            to="/dashboard/report"
            variant="light"
            className="mt-6 rounded-lg"
            iconRight={<ArrowRight className="size-4 text-teal-300" aria-hidden />}
          >
            Report your first issue
          </ButtonLink>
        </div>
        <ol className="space-y-3">
          {steps.map(({ icon: Icon, title, body }, i) => (
            <li
              key={title}
              className="flex gap-3.5 rounded-xl bg-slate-50/80 p-4 ring-1 ring-slate-200/70"
            >
              <span className="bg-surface relative grid size-9 shrink-0 place-items-center rounded-lg text-indigo-600 shadow-xs ring-1 ring-slate-200">
                <Icon className="size-4" aria-hidden />
                <span className="bg-brand-950 absolute -top-1.5 -left-1.5 grid size-4.5 place-items-center rounded-full font-mono text-[9.5px] font-semibold text-teal-300">
                  {i + 1}
                </span>
              </span>
              <div>
                <p className="text-[13.5px] font-medium text-slate-900">{title}</p>
                <p className="mt-0.5 text-[13px] text-slate-500">{body}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
