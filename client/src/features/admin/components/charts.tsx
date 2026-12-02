import { useId } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { usePrefersReducedMotion } from '@/hooks/usePrefersReducedMotion';
import { STATUS_LABELS, type ComplaintStatus } from '@/types/complaint';
import { BREAKDOWN_SERIES, STATUS_COLORS } from './chartColors';
import { formatYmdLong, formatYmdShort } from '../dates';

/**
 * Recharts wrappers styled with CivicTrack tokens. This module is only
 * imported by admin pages, so citizens never download Recharts.
 * Each chart is decorative for screen readers (the pages provide a text
 * summary and a "View data" table), so Recharts' keyboard layer is off:
 * inside an aria-hidden container it would create focus stops that
 * assistive tech announces as nothing (axe: aria-hidden-focus).
 */

const axisTick = { fill: '#64748b', fontSize: 12 };
const gridStroke = '#e2e8f0';

function ChartTooltip({
  active,
  payload,
  label,
  labelFormatter,
}: {
  active?: boolean;
  payload?: { name?: string; value?: number; color?: string; payload?: { fill?: string } }[];
  label?: string | number;
  labelFormatter?: (label: string) => string;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-brand-950 shadow-overlay rounded-lg px-3 py-2 text-[12px] text-white">
      {label !== undefined && label !== '' ? (
        <p className="mb-1 font-medium text-slate-300">
          {labelFormatter ? labelFormatter(String(label)) : label}
        </p>
      ) : null}
      {payload.map((p) => (
        <p key={p.name} className="flex items-center gap-2">
          <span
            className="size-2 rounded-full"
            style={{ background: p.color ?? p.payload?.fill }}
            aria-hidden
          />
          <span className="text-slate-300">{p.name}</span>
          <span className="ml-auto pl-3 font-semibold tabular-nums">{p.value}</span>
        </p>
      ))}
    </div>
  );
}

export function TrendChart({
  data,
  bucket,
  height = 260,
  compact = false,
}: {
  data: { date: string; count: number }[];
  bucket: 'day' | 'week';
  height?: number;
  compact?: boolean;
}) {
  const id = useId();
  const reduced = usePrefersReducedMotion();
  return (
    <div style={{ height }} aria-hidden>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart
          accessibilityLayer={false}
          data={data}
          margin={{ top: 8, right: compact ? 0 : 8, left: compact ? 0 : -18, bottom: 0 }}
        >
          <defs>
            <linearGradient id={`${id}-fill`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#14b8a6" stopOpacity={0.28} />
              <stop offset="100%" stopColor="#14b8a6" stopOpacity={0} />
            </linearGradient>
          </defs>
          {!compact ? (
            <CartesianGrid stroke={gridStroke} strokeDasharray="3 3" vertical={false} />
          ) : null}
          <XAxis
            dataKey="date"
            hide={compact}
            tick={axisTick}
            tickLine={false}
            axisLine={false}
            tickFormatter={formatYmdShort}
            minTickGap={24}
          />
          <YAxis
            hide={compact}
            allowDecimals={false}
            tick={axisTick}
            tickLine={false}
            axisLine={false}
            width={40}
          />
          <Tooltip
            cursor={{ stroke: '#94a3b8', strokeDasharray: '3 3' }}
            content={
              <ChartTooltip
                labelFormatter={(d) =>
                  bucket === 'week' ? `Week of ${formatYmdLong(d)}` : formatYmdLong(d)
                }
              />
            }
          />
          <Area
            type="monotone"
            dataKey="count"
            name="Submitted"
            stroke="#0d9488"
            strokeWidth={2}
            fill={`url(#${id}-fill)`}
            isAnimationActive={!reduced}
            dot={false}
            activeDot={{ r: 4, strokeWidth: 0, fill: '#0d9488' }}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export function StatusDonut({ byStatus }: { byStatus: Record<ComplaintStatus, number> }) {
  const reduced = usePrefersReducedMotion();
  const data = (Object.keys(STATUS_LABELS) as ComplaintStatus[]).map((s) => ({
    status: s,
    name: STATUS_LABELS[s],
    value: byStatus[s],
  }));
  return (
    <div className="h-52" aria-hidden>
      <ResponsiveContainer width="100%" height="100%">
        <PieChart accessibilityLayer={false}>
          <Pie
            rootTabIndex={-1}
            data={data.filter((d) => d.value > 0)}
            dataKey="value"
            nameKey="name"
            innerRadius="62%"
            outerRadius="92%"
            paddingAngle={2}
            stroke="none"
            isAnimationActive={!reduced}
          >
            {data
              .filter((d) => d.value > 0)
              .map((d) => (
                <Cell key={d.status} fill={STATUS_COLORS[d.status]} />
              ))}
          </Pie>
          <Tooltip content={<ChartTooltip />} />
        </PieChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Horizontal stacked bars: open / resolved / rejected per row. */
export function BreakdownBars({
  data,
  height,
}: {
  data: { label: string; open: number; resolved: number; rejected: number }[];
  height?: number;
}) {
  const reduced = usePrefersReducedMotion();
  return (
    <div style={{ height: height ?? Math.max(160, data.length * 38 + 24) }} aria-hidden>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          accessibilityLayer={false}
          data={data}
          layout="vertical"
          margin={{ top: 0, right: 12, left: 0, bottom: 0 }}
          barCategoryGap={8}
        >
          <CartesianGrid stroke={gridStroke} strokeDasharray="3 3" horizontal={false} />
          <XAxis
            type="number"
            allowDecimals={false}
            tick={axisTick}
            tickLine={false}
            axisLine={false}
          />
          <YAxis
            type="category"
            dataKey="label"
            tick={{ ...axisTick, fill: '#334155' }}
            tickLine={false}
            axisLine={false}
            width={150}
          />
          <Tooltip cursor={{ fill: '#f1f5f9' }} content={<ChartTooltip />} />
          {BREAKDOWN_SERIES.map((s, i) => (
            <Bar
              key={s.key}
              dataKey={s.key}
              name={s.label}
              stackId="a"
              fill={s.color}
              radius={i === BREAKDOWN_SERIES.length - 1 ? [0, 4, 4, 0] : 0}
              isAnimationActive={!reduced}
            />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
