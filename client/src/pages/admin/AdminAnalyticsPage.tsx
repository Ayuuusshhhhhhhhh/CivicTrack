import { BarChart3, CalendarRange, Clock3, Globe2 } from 'lucide-react';
import type { ReactNode } from 'react';
import { useSearchParams } from 'react-router';
import { PageHeader } from '@/components/app/PageHeader';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/Feedback';
import { BREAKDOWN_SERIES, STATUS_COLORS } from '@/features/admin/components/chartColors';
import { BreakdownBars, StatusDonut, TrendChart } from '@/features/admin/components/charts';
import {
  addDaysYmd,
  browserTimeZone,
  formatHours,
  formatYmdLong,
  isYmd,
  todayYmd,
} from '@/features/admin/dates';
import { useAdminAnalytics } from '@/features/admin/hooks';
import { useDocumentMeta } from '@/hooks/useDocumentMeta';
import { getErrorMessage } from '@/lib/api';
import { cn } from '@/lib/cn';
import type { AdminAnalytics } from '@/types/admin';
import {
  CATEGORY_LABELS,
  DEPARTMENT_LABELS,
  STATUS_LABELS,
  type ComplaintStatus,
} from '@/types/complaint';

/**
 * Analytics for complaints *submitted* in a date range, computed by
 * GET /api/admin/analytics (MongoDB aggregation). The range is a pair of
 * calendar dates in the admin's own time zone, which is sent as `tz`, so
 * "today" and day boundaries match the admin's clock.
 * URL: ?range=7d|30d|90d|12m  or  ?range=custom&from=YYYY-MM-DD&to=YYYY-MM-DD
 */
const PRESETS = [
  { key: '7d', label: '7 days', days: 7 },
  { key: '30d', label: '30 days', days: 30 },
  { key: '90d', label: '90 days', days: 90 },
  { key: '12m', label: '12 months', days: 365 },
] as const;
type PresetKey = (typeof PRESETS)[number]['key'];

function resolveRange(params: URLSearchParams) {
  const today = todayYmd();
  const from = params.get('from');
  const to = params.get('to');
  if (params.get('range') === 'custom' && isYmd(from) && isYmd(to) && from <= to) {
    return { key: 'custom' as const, from, to: to > today ? today : to };
  }
  const preset = PRESETS.find((p) => p.key === params.get('range')) ?? PRESETS[1];
  return { key: preset.key as PresetKey, from: addDaysYmd(today, -(preset.days - 1)), to: today };
}

const pct = (n: number, total: number) =>
  total > 0 ? `${Math.round((n / total) * 1000) / 10}%` : '—';

export default function AdminAnalyticsPage() {
  useDocumentMeta('Analytics · CivicTrack admin', 'light');
  const [params, setParams] = useSearchParams();
  const tz = browserTimeZone();
  const range = resolveRange(params);
  const query = useAdminAnalytics(range.from, range.to, tz);
  const data = query.data;
  const refreshing = query.status === 'loading' && data !== undefined;

  const setPreset = (key: PresetKey) => setParams(key === '30d' ? {} : { range: key });
  const setCustom = (from: string, to: string) => {
    if (isYmd(from) && isYmd(to) && from <= to) setParams({ range: 'custom', from, to });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Analytics"
        description="How complaints are flowing through the city's departments, based on when they were submitted."
      />

      <div className="bg-surface shadow-card flex flex-col gap-3 rounded-2xl p-3 ring-1 ring-slate-200/80 md:flex-row md:items-center md:justify-between">
        <div
          role="group"
          aria-label="Date range"
          className="flex flex-wrap gap-1 rounded-xl bg-slate-100/80 p-1"
        >
          {PRESETS.map((p) => (
            <button
              key={p.key}
              type="button"
              onClick={() => setPreset(p.key)}
              aria-pressed={range.key === p.key}
              className={cn(
                'h-8 rounded-lg px-3 text-[13px] font-medium transition-colors',
                range.key === p.key
                  ? 'bg-surface text-slate-900 shadow-xs ring-1 ring-slate-200'
                  : 'text-slate-600 hover:text-slate-900',
              )}
            >
              {p.label}
            </button>
          ))}
        </div>
        <fieldset className="flex flex-wrap items-center gap-2">
          <legend className="sr-only">Custom range</legend>
          <CalendarRange className="size-4 text-slate-400" aria-hidden />
          <label>
            <span className="sr-only">From date</span>
            <input
              type="date"
              value={range.from}
              max={range.to}
              onChange={(e) => setCustom(e.target.value, range.to)}
              className="bg-surface h-9 rounded-lg px-2.5 text-[13px] text-slate-700 shadow-xs ring-1 ring-slate-300/80 ring-inset focus:ring-indigo-500 focus:outline-none"
            />
          </label>
          <span className="text-[12.5px] text-slate-400" aria-hidden>
            to
          </span>
          <label>
            <span className="sr-only">To date</span>
            <input
              type="date"
              value={range.to}
              min={range.from}
              max={todayYmd()}
              onChange={(e) => setCustom(range.from, e.target.value)}
              className="bg-surface h-9 rounded-lg px-2.5 text-[13px] text-slate-700 shadow-xs ring-1 ring-slate-300/80 ring-inset focus:ring-indigo-500 focus:outline-none"
            />
          </label>
        </fieldset>
      </div>

      {query.status === 'error' && !data ? (
        <ErrorState
          title="Couldn't load analytics"
          message={getErrorMessage(query.error)}
          onRetry={query.retry}
        />
      ) : !data ? (
        <AnalyticsSkeleton />
      ) : (
        <div
          className={cn('space-y-6 transition-opacity duration-200', refreshing && 'opacity-60')}
          aria-busy={query.status === 'loading'}
        >
          {query.status === 'error' ? (
            <ErrorState
              compact
              title="Couldn't refresh"
              message={`${getErrorMessage(query.error)} Showing the last results.`}
              onRetry={query.retry}
            />
          ) : null}
          <p
            className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-slate-500"
            aria-live="polite"
          >
            <span>
              Complaints submitted{' '}
              <strong className="font-medium text-slate-700">
                {formatYmdLong(data.range.from)}
              </strong>{' '}
              –{' '}
              <strong className="font-medium text-slate-700">{formatYmdLong(data.range.to)}</strong>
            </span>
            <span className="flex items-center gap-1">
              <Globe2 className="size-3.5" aria-hidden /> {data.range.tz}
            </span>
            <span>{data.range.bucket === 'day' ? 'Daily' : 'Weekly (Mon–Sun)'} buckets</span>
          </p>

          <Kpis data={data} />

          {data.totals.submitted === 0 ? (
            <div className="bg-surface shadow-card rounded-2xl ring-1 ring-slate-200/80">
              <EmptyState
                icon={BarChart3}
                title="No complaints in this range"
                description="Nothing was submitted between these dates. Try a longer range."
              />
            </div>
          ) : (
            <>
              <ChartCard
                title="Submissions over time"
                subtitle={`${data.totals.submitted} complaints · ${data.range.bucket === 'day' ? 'per day' : 'per week'}`}
                table={
                  <DataTable
                    head={[data.range.bucket === 'day' ? 'Date' : 'Week starting', 'Submitted']}
                    rows={data.trend.map((t) => [formatYmdLong(t.date), t.count])}
                  />
                }
              >
                <TrendChart data={data.trend} bucket={data.range.bucket} />
              </ChartCard>

              <div className="grid gap-6 xl:grid-cols-[22rem_minmax(0,1fr)]">
                <ChartCard
                  title="Status distribution"
                  subtitle="Current status of complaints submitted in this range"
                  table={
                    <DataTable
                      head={['Status', 'Complaints', 'Share']}
                      rows={(Object.keys(STATUS_LABELS) as ComplaintStatus[]).map((s) => [
                        STATUS_LABELS[s],
                        data.byStatus[s],
                        pct(data.byStatus[s], data.totals.submitted),
                      ])}
                    />
                  }
                >
                  <StatusDonut byStatus={data.byStatus} />
                  <ul className="mt-4 grid grid-cols-2 gap-2">
                    {(Object.keys(STATUS_LABELS) as ComplaintStatus[]).map((s) => (
                      <li
                        key={s}
                        className="flex items-center gap-2 rounded-lg bg-slate-50 px-2.5 py-2 text-[12.5px]"
                      >
                        <span
                          className="size-2.5 rounded-full"
                          style={{ background: STATUS_COLORS[s] }}
                          aria-hidden
                        />
                        <span className="text-slate-600">{STATUS_LABELS[s]}</span>
                        <span className="ml-auto font-semibold text-slate-900 tabular-nums">
                          {data.byStatus[s]}
                        </span>
                      </li>
                    ))}
                  </ul>
                </ChartCard>

                <ChartCard
                  title="By category"
                  subtitle="Open, resolved and rejected per category"
                  legend
                  table={
                    <DataTable
                      head={['Category', 'Total', 'Open', 'Resolved', 'Rejected']}
                      rows={data.byCategory.map((r) => [
                        CATEGORY_LABELS[r.category],
                        r.total,
                        r.open,
                        r.resolved,
                        r.rejected,
                      ])}
                    />
                  }
                >
                  <BreakdownBars
                    data={data.byCategory.map((r) => ({
                      label: CATEGORY_LABELS[r.category],
                      ...r,
                    }))}
                  />
                </ChartCard>
              </div>

              <ChartCard
                title="Department workload"
                subtitle="Complaints per department, including those not yet assigned"
                legend
                table={
                  <DataTable
                    head={['Department', 'Total', 'Open', 'Resolved', 'Rejected']}
                    rows={data.byDepartment.map((r) => [
                      r.department === 'unassigned'
                        ? 'Unassigned'
                        : DEPARTMENT_LABELS[r.department],
                      r.total,
                      r.open,
                      r.resolved,
                      r.rejected,
                    ])}
                  />
                }
              >
                <BreakdownBars
                  data={data.byDepartment.map((r) => ({
                    label:
                      r.department === 'unassigned'
                        ? 'Unassigned'
                        : DEPARTMENT_LABELS[r.department],
                    ...r,
                  }))}
                />
              </ChartCard>
            </>
          )}
        </div>
      )}
    </div>
  );
}

function Kpis({ data }: { data: AdminAnalytics }) {
  const open = data.byStatus.pending + data.byStatus.in_progress;
  const items = [
    { label: 'Submitted', value: String(data.totals.submitted) },
    { label: 'Open', value: String(open), hint: 'Pending + in progress' },
    {
      label: 'Resolved',
      value: String(data.byStatus.resolved),
      hint: pct(data.byStatus.resolved, data.totals.submitted) + ' of submitted',
    },
    { label: 'Rejected', value: String(data.byStatus.rejected) },
    {
      label: 'Avg. time to resolve',
      value: formatHours(data.resolution.averageHours),
      hint: data.resolution.count ? `${data.resolution.count} resolved` : 'No resolved complaints',
      icon: true,
    },
    {
      label: 'Median time to resolve',
      value: formatHours(data.resolution.medianHours),
      icon: true,
    },
  ];
  return (
    <ul className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
      {items.map((item) => (
        <li
          key={item.label}
          className="bg-surface shadow-card rounded-2xl p-4 ring-1 ring-slate-200/80"
        >
          <p className="flex items-center gap-1.5 text-[12.5px] text-slate-500">
            {item.icon ? <Clock3 className="size-3.5" aria-hidden /> : null}
            {item.label}
          </p>
          <p
            className="mt-2 text-[1.5rem] leading-none font-semibold tracking-[-0.02em] text-slate-900 tabular-nums"
            data-analytics-kpi={item.label}
          >
            {item.value}
          </p>
          {item.hint ? (
            <p className="mt-1.5 truncate text-[12px] text-slate-400">{item.hint}</p>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

function ChartCard({
  title,
  subtitle,
  legend,
  table,
  children,
}: {
  title: string;
  subtitle: string;
  legend?: boolean;
  table: ReactNode;
  children: ReactNode;
}) {
  return (
    <section
      className="bg-surface shadow-card rounded-2xl p-5 ring-1 ring-slate-200/80"
      aria-label={title}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-[14.5px] font-semibold text-slate-900">{title}</h2>
          <p className="mt-0.5 text-[12.5px] text-slate-500">{subtitle}</p>
        </div>
        {legend ? (
          <ul className="flex gap-3 text-[12px] text-slate-600" aria-hidden>
            {BREAKDOWN_SERIES.map((s) => (
              <li key={s.key} className="flex items-center gap-1.5">
                <span className="size-2.5 rounded-sm" style={{ background: s.color }} /> {s.label}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
      <div className="mt-4">{children}</div>
      {/* The chart is visual only; this table carries the same numbers for everyone. */}
      <details className="group mt-4 border-t border-slate-100 pt-3">
        <summary className="cursor-pointer text-[12.5px] font-medium text-indigo-700 select-none hover:text-indigo-800">
          View data
        </summary>
        <div className="mt-3 overflow-x-auto">{table}</div>
      </details>
    </section>
  );
}

function DataTable({ head, rows }: { head: string[]; rows: (string | number)[][] }) {
  return (
    <table className="w-full text-left text-[13px]">
      <thead>
        <tr className="text-[11.5px] tracking-wide text-slate-500 uppercase">
          {head.map((h, i) => (
            <th
              key={h}
              scope="col"
              className={cn('py-1.5 pr-4 font-medium', i > 0 && 'text-right')}
            >
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody className="divide-y divide-slate-100">
        {rows.map((row) => (
          <tr key={String(row[0])}>
            {row.map((cell, i) =>
              i === 0 ? (
                <th key={i} scope="row" className="py-1.5 pr-4 font-normal text-slate-700">
                  {cell}
                </th>
              ) : (
                <td key={i} className="py-1.5 pr-4 text-right text-slate-900 tabular-nums">
                  {cell}
                </td>
              ),
            )}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function AnalyticsSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true">
      <span className="sr-only" role="status">
        Loading analytics
      </span>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} className="h-24 rounded-2xl" />
        ))}
      </div>
      <Skeleton className="h-80 rounded-2xl" />
      <div className="grid gap-6 xl:grid-cols-2">
        <Skeleton className="h-72 rounded-2xl" />
        <Skeleton className="h-72 rounded-2xl" />
      </div>
    </div>
  );
}
