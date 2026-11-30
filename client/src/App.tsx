import { Activity, CheckCircle2, Loader2, MapPin, RefreshCw, XCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api, getErrorMessage, type ApiSuccess } from '@/lib/api';
import { cn } from '@/lib/cn';

/**
 * Phase 1 setup check, not part of the final product.
 * It confirms that Vite, Tailwind tokens, the Inter font, Lucide icons and
 * the /api proxy to Express all work. Phase 4 replaces it with the router
 * and landing page.
 */

interface Health {
  status: string;
  database: string;
  uptime: number;
  timestamp: string;
}

type CheckState =
  | { kind: 'loading' }
  | { kind: 'ok'; data: Health; latencyMs: number }
  | { kind: 'error'; message: string };

const palette = [
  { name: 'brand-950', className: 'bg-brand-950' },
  { name: 'brand-900', className: 'bg-brand-900' },
  { name: 'brand-700', className: 'bg-brand-700' },
  { name: 'indigo-600', className: 'bg-indigo-600' },
  { name: 'teal-500', className: 'bg-teal-500' },
  { name: 'emerald-500', className: 'bg-emerald-500' },
  { name: 'slate-200', className: 'bg-slate-200' },
  { name: 'canvas', className: 'bg-canvas ring-1 ring-slate-200 ring-inset' },
];

const statuses = [
  {
    label: 'Pending',
    className: 'bg-status-pending-bg text-status-pending',
    dot: 'bg-status-pending',
  },
  {
    label: 'In Progress',
    className: 'bg-status-progress-bg text-status-progress',
    dot: 'bg-status-progress',
  },
  {
    label: 'Resolved',
    className: 'bg-status-resolved-bg text-status-resolved',
    dot: 'bg-status-resolved',
  },
  {
    label: 'Rejected',
    className: 'bg-status-rejected-bg text-status-rejected',
    dot: 'bg-status-rejected',
  },
];

export default function App() {
  const [check, setCheck] = useState<CheckState>({ kind: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    // `ignore` prevents a stale response from overwriting a newer one
    // (and avoids setting state after unmount).
    let ignore = false;
    const started = performance.now();
    api
      .get<ApiSuccess<Health>>('/health')
      .then((res) => {
        if (!ignore) {
          setCheck({
            kind: 'ok',
            data: res.data.data,
            latencyMs: Math.round(performance.now() - started),
          });
        }
      })
      .catch((error: unknown) => {
        if (!ignore) setCheck({ kind: 'error', message: getErrorMessage(error) });
      });
    return () => {
      ignore = true;
    };
  }, [attempt]);

  const runCheck = () => {
    setCheck({ kind: 'loading' });
    setAttempt((n) => n + 1);
  };

  return (
    <div className="min-h-screen">
      <header className="bg-surface border-b border-slate-200">
        <div className="mx-auto flex h-16 max-w-5xl items-center gap-2.5 px-6">
          <span className="bg-brand-900 grid size-8 place-items-center rounded-lg text-teal-400">
            <MapPin className="size-4.5" strokeWidth={2.25} aria-hidden />
          </span>
          <span className="text-brand-900 text-[15px] font-semibold tracking-tight">
            CivicTrack
          </span>
          <span className="ml-2 rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
            Phase 1 · Setup check
          </span>
        </div>
      </header>

      <main className="mx-auto grid max-w-5xl gap-6 px-6 py-12 md:grid-cols-5">
        <section className="animate-slide-up md:col-span-3">
          <p className="text-sm font-medium text-indigo-600">Foundation</p>
          <h1 className="text-brand-950 mt-2 text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
            Project scaffold is running.
          </h1>
          <p className="mt-3 max-w-prose text-[15px] leading-relaxed text-slate-600">
            This screen verifies the toolchain end to end. The client is served by Vite, styled with
            the CivicTrack design tokens, and talks to the Express API through the development
            proxy.
          </p>

          <div className="bg-surface shadow-card mt-8 rounded-xl border border-slate-200 p-5">
            <h2 className="text-sm font-semibold text-slate-900">Colour tokens</h2>
            <ul className="mt-4 grid grid-cols-4 gap-3 sm:grid-cols-8">
              {palette.map((swatch) => (
                <li key={swatch.name} className="flex flex-col gap-1.5">
                  <span className={cn('h-10 rounded-lg', swatch.className)} />
                  <span className="truncate font-mono text-[11px] text-slate-500">
                    {swatch.name}
                  </span>
                </li>
              ))}
            </ul>

            <h2 className="mt-6 text-sm font-semibold text-slate-900">Status badges</h2>
            <ul className="mt-3 flex flex-wrap gap-2">
              {statuses.map((s) => (
                <li
                  key={s.label}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium',
                    s.className,
                  )}
                >
                  <span className={cn('size-1.5 rounded-full', s.dot)} aria-hidden />
                  {s.label}
                </li>
              ))}
            </ul>
          </div>
        </section>

        <aside className="animate-slide-up md:col-span-2">
          <div className="bg-surface shadow-card rounded-xl border border-slate-200 p-5">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <Activity className="size-4 text-slate-400" aria-hidden />
                API health
              </h2>
              <button
                type="button"
                onClick={runCheck}
                disabled={check.kind === 'loading'}
                className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50"
              >
                <RefreshCw
                  className={cn('size-3.5', check.kind === 'loading' && 'animate-spin')}
                  aria-hidden
                />
                Re-check
              </button>
            </div>

            <div className="mt-4" aria-live="polite">
              {check.kind === 'loading' && (
                <p className="flex items-center gap-2 text-sm text-slate-500">
                  <Loader2 className="size-4 animate-spin" aria-hidden /> Contacting GET
                  /api/health…
                </p>
              )}
              {check.kind === 'ok' && (
                <div className="space-y-3">
                  <p className="text-status-resolved flex items-center gap-2 text-sm font-medium">
                    <CheckCircle2 className="size-4" aria-hidden /> Connected to the API
                  </p>
                  <dl className="grid grid-cols-2 gap-y-2 text-sm">
                    <dt className="text-slate-500">Status</dt>
                    <dd className="text-right font-mono text-slate-900">{check.data.status}</dd>
                    <dt className="text-slate-500">Database</dt>
                    <dd className="text-right font-mono text-slate-900">{check.data.database}</dd>
                    <dt className="text-slate-500">Latency</dt>
                    <dd className="text-right font-mono text-slate-900">{check.latencyMs} ms</dd>
                    <dt className="text-slate-500">Server uptime</dt>
                    <dd className="text-right font-mono text-slate-900">{check.data.uptime}s</dd>
                  </dl>
                </div>
              )}
              {check.kind === 'error' && (
                <div className="space-y-2">
                  <p className="text-status-rejected flex items-center gap-2 text-sm font-medium">
                    <XCircle className="size-4" aria-hidden /> {check.message}
                  </p>
                  <p className="text-xs leading-relaxed text-slate-500">
                    Start the API with{' '}
                    <code className="font-mono text-slate-700">npm run dev:server</code>, then
                    re-check.
                  </p>
                </div>
              )}
            </div>
          </div>
        </aside>
      </main>
    </div>
  );
}
