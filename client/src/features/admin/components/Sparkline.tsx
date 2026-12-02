import { useId, useState, type PointerEvent } from 'react';
import { formatYmdLong } from '../dates';
import { monotonePath } from './monotonePath';

/**
 * Lightweight trend line for the admin overview: plain SVG, no chart
 * library. It replaces the compact Recharts AreaChart there, so the
 * overview no longer downloads the ~127 KB (gzip) charts chunk. It draws
 * the same thing: a monotone curve with a teal gradient fill and a hover
 * readout of the day's count.
 *
 * Decorative for assistive tech (aria-hidden): the page renders the same
 * numbers as screen-reader text next to it.
 */
const W = 1000; // viewBox units; the SVG stretches to its container
const PAD_TOP = 8;

export function Sparkline({
  data,
  height = 120,
}: {
  data: { date: string; count: number }[];
  height?: number;
}) {
  const id = useId();
  const [active, setActive] = useState<number | null>(null);
  if (data.length === 0) return <div style={{ height }} aria-hidden />;

  const max = Math.max(1, ...data.map((d) => d.count));
  const step = data.length > 1 ? W / (data.length - 1) : 0;
  const points = data.map((d, i) => ({
    x: data.length > 1 ? i * step : W / 2,
    y: PAD_TOP + (height - PAD_TOP) * (1 - d.count / max),
  }));
  const line = monotonePath(points);
  const area = `${line} L${points.at(-1)!.x},${height} L${points[0]!.x},${height} Z`;

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    const fraction = rect.width > 0 ? (event.clientX - rect.left) / rect.width : 0;
    setActive(Math.min(data.length - 1, Math.max(0, Math.round(fraction * (data.length - 1)))));
  }

  const point = active === null ? null : points[active];
  const leftPct = point ? (point.x / W) * 100 : 0;

  return (
    <div
      className="relative"
      style={{ height }}
      aria-hidden
      onPointerMove={onPointerMove}
      onPointerLeave={() => setActive(null)}
    >
      <svg
        className="absolute inset-0 size-full overflow-visible"
        viewBox={`0 0 ${W} ${height}`}
        preserveAspectRatio="none"
      >
        <defs>
          <linearGradient id={`${id}-fill`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#14b8a6" stopOpacity={0.28} />
            <stop offset="100%" stopColor="#14b8a6" stopOpacity={0} />
          </linearGradient>
        </defs>
        <path d={area} fill={`url(#${id}-fill)`} />
        <path
          d={line}
          fill="none"
          stroke="#0d9488"
          strokeWidth={2}
          strokeLinejoin="round"
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
        />
        {point ? (
          <line
            x1={point.x}
            x2={point.x}
            y1={0}
            y2={height}
            stroke="#94a3b8"
            strokeDasharray="3 3"
            vectorEffect="non-scaling-stroke"
          />
        ) : null}
      </svg>
      {point && active !== null ? (
        <>
          {/* HTML, not SVG, so the dot stays round when the SVG stretches. */}
          <span
            className="pointer-events-none absolute size-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-teal-600 ring-2 ring-white"
            style={{ left: `${leftPct}%`, top: point.y }}
          />
          <div
            className="pointer-events-none absolute top-0 z-10 rounded-lg bg-slate-900 px-2.5 py-1.5 text-[12px] whitespace-nowrap text-white shadow-lg"
            style={{
              left: `${leftPct}%`,
              transform: `translateX(${leftPct > 70 ? '-105%' : leftPct < 30 ? '5%' : '-50%'})`,
            }}
          >
            <div className="text-slate-300">{formatYmdLong(data[active]!.date)}</div>
            <div className="font-semibold tabular-nums">{data[active]!.count} submitted</div>
          </div>
        </>
      ) : null}
    </div>
  );
}
