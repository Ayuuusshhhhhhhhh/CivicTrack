import { ArrowLeft, Check } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { useDocumentMeta } from '@/hooks/useDocumentMeta';
import { Logo } from '@/components/ui/Logo';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { SkipLink } from './SkipLink';

interface AuthLayoutProps {
  title: string;
  subtitle: ReactNode;
  documentTitle: string;
  children: ReactNode;
  footer: ReactNode;
}

/**
 * Split layout for login/register on the dark marketing theme.
 * Left (lg+): brand panel with a small product moment. Right: the form.
 * On mobile the brand panel is dropped entirely and the form gets a
 * compact header; it's a different layout, not a shrunken one.
 */
export function AuthLayout({ title, subtitle, documentTitle, children, footer }: AuthLayoutProps) {
  useDocumentMeta(`${documentTitle} · CivicTrack`, 'dark');

  return (
    <div className="bg-ink-950 relative isolate min-h-dvh text-slate-200 selection:bg-teal-300/30 selection:text-white lg:grid lg:grid-cols-[1.05fr_1fr]">
      <SkipLink />
      <BrandPanel />

      <div className="relative flex min-h-dvh flex-col">
        {/* Mobile-only atmosphere */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 -z-10 overflow-hidden lg:hidden"
        >
          <div className="absolute -top-40 left-1/2 size-[30rem] -translate-x-1/2 rounded-full bg-teal-500/[0.14] blur-[100px]" />
          <div className="bg-grid absolute inset-0 opacity-50" />
        </div>

        <header className="flex items-center justify-between px-5 py-5 sm:px-10">
          <span className="lg:invisible">
            <Logo />
          </span>
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] text-slate-400 transition-colors hover:bg-white/[0.05] hover:text-white"
          >
            <ArrowLeft className="size-4" aria-hidden /> Back to home
          </Link>
        </header>

        <main id="main" className="flex flex-1 items-center justify-center px-5 pb-12 sm:px-10">
          <div className="w-full max-w-[26rem]">
            <div className="animate-rise-in">
              <h1 className="text-[2rem] leading-tight font-semibold tracking-[-0.035em] text-white">
                {title}
              </h1>
              <p className="mt-2 text-[15px] text-slate-400">{subtitle}</p>
            </div>
            <div className="animate-rise-in mt-8" style={{ animationDelay: '100ms' }}>
              {children}
            </div>
            <div
              className="animate-rise-in mt-8 text-center text-sm text-slate-400"
              style={{ animationDelay: '180ms' }}
            >
              {footer}
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}

const promises = [
  'A unique tracking ID for every report',
  'Status updates you can follow at any time',
  'A permanent, accountable history',
];

function BrandPanel() {
  return (
    // Decorative: hidden from assistive tech, and `inert` so its logo link
    // can't take keyboard focus either (the form has its own home link).
    <aside
      aria-hidden
      inert
      className="bg-ink-900 relative hidden overflow-hidden border-r border-white/[0.06] lg:flex lg:flex-col lg:justify-between lg:p-12 xl:p-16"
    >
      <div className="absolute inset-0 -z-0 bg-[radial-gradient(90%_70%_at_20%_0%,#0f2347_0%,transparent_60%)]" />
      <div className="animate-drift absolute -bottom-40 -left-20 size-[36rem] rounded-full bg-teal-500/[0.14] blur-[120px]" />
      <div className="bg-grid absolute inset-0 opacity-60" />

      <div className="relative">
        <Logo />
      </div>

      <div className="relative max-w-md">
        <p className="text-[2.6rem] leading-[1.05] font-semibold tracking-[-0.04em] text-white">
          Old civic problems.
          <br />
          <span className="text-gradient-accent">A smarter way forward.</span>
        </p>
        <ul className="mt-8 space-y-3">
          {promises.map((item) => (
            <li key={item} className="flex items-center gap-3 text-[15px] text-slate-300">
              <span className="grid size-5 place-items-center rounded-full bg-teal-400/15 ring-1 ring-teal-300/30">
                <Check className="size-3 text-teal-300" strokeWidth={3} />
              </span>
              {item}
            </li>
          ))}
        </ul>
      </div>

      <div className="relative">
        <div className="glass animate-float-slow bg-ink-800/60 max-w-sm rounded-2xl p-4">
          <div className="flex items-center justify-between">
            <span className="font-mono text-xs text-slate-400">CIV-2026-000148</span>
            <StatusBadge status="resolved" tone="dark" />
          </div>
          <p className="mt-2.5 text-sm text-white">Deep pothole near Bus Stop 14</p>
          <p className="mt-1 text-xs text-slate-500">Resolved by Roads and Infrastructure</p>
        </div>
        <p className="mt-3 text-[11px] text-slate-600">Illustrative example</p>
      </div>
    </aside>
  );
}
