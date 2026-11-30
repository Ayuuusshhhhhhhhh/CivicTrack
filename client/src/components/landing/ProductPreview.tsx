import {
  Bell,
  ChevronRight,
  Construction,
  Droplets,
  FileText,
  LayoutDashboard,
  Lightbulb,
  Plus,
  Search,
  Trash2,
  Waves,
  type LucideIcon,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { Container } from '@/components/ui/Container';
import { LogoMark } from '@/components/ui/Logo';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { useInView } from '@/hooks/useInView';
import { cn } from '@/lib/cn';
import type { ComplaintStatus } from '@/types/complaint';
import { SectionHeading } from './SectionHeading';

/**
 * A browser-framed mockup of the citizen dashboard (light product theme).
 * Every value here is sample data and is labelled as such on screen.
 * The whole mockup is aria-hidden; a text summary is provided instead.
 */
interface SampleComplaint {
  id: string;
  title: string;
  area: string;
  icon: LucideIcon;
  status: ComplaintStatus;
  updated: string;
}

const sampleComplaints: SampleComplaint[] = [
  {
    id: 'CIV-2026-000148',
    title: 'Deep pothole near Bus Stop 14',
    area: 'MG Road, Sector 4',
    icon: Construction,
    status: 'in_progress',
    updated: '2h ago',
  },
  {
    id: 'CIV-2026-000131',
    title: 'Streetlight out on Park Lane',
    area: 'Park Lane, Sector 7',
    icon: Lightbulb,
    status: 'resolved',
    updated: 'Yesterday',
  },
  {
    id: 'CIV-2026-000127',
    title: 'Leaking main outside school',
    area: 'Station Road',
    icon: Droplets,
    status: 'pending',
    updated: '3 days ago',
  },
  {
    id: 'CIV-2026-000119',
    title: 'Overflowing bin at market',
    area: 'Old Market, Sector 2',
    icon: Trash2,
    status: 'resolved',
    updated: 'Last week',
  },
  {
    id: 'CIV-2026-000102',
    title: 'Drain blocked after rain',
    area: 'Canal Street',
    icon: Waves,
    status: 'rejected',
    updated: 'Last week',
  },
];

const sampleStats = [
  { label: 'Total reports', value: 12, tone: 'text-brand-950' },
  { label: 'Pending', value: 3, tone: 'text-status-pending' },
  { label: 'In progress', value: 4, tone: 'text-status-progress' },
  { label: 'Resolved', value: 5, tone: 'text-status-resolved' },
];

export function ProductPreview() {
  const [ref, inView] = useInView<HTMLDivElement>({ threshold: 0.2 });

  return (
    <section aria-labelledby="preview-title" className="relative overflow-hidden py-20 sm:py-28">
      <div
        aria-hidden
        className="pointer-events-none absolute top-[40%] left-1/2 -z-10 h-[36rem] w-[64rem] -translate-x-1/2 rounded-full bg-teal-500/[0.09] blur-[120px]"
      />
      <Container>
        <SectionHeading
          id="preview-title"
          eyebrow="Product preview"
          title="Your reports, always one glance away."
          description="The citizen dashboard shows every complaint you've filed, where it stands and what happened along the way."
        />

        <p className="sr-only">
          Illustration of the citizen dashboard with sample data: summary counts by status and a
          list of five example complaints with their tracking IDs and statuses.
        </p>

        {/* Tilts back in 3D and settles flat as it scrolls into view. */}
        <div ref={ref} className="mt-14 [perspective:2000px] sm:mt-20" aria-hidden>
          <div
            className={cn(
              'relative mx-auto max-w-5xl origin-top transition-[transform,opacity] duration-[1400ms] ease-(--ease-out-expo)',
              inView
                ? '[transform:rotateX(0deg)_translateY(0)] opacity-100'
                : '[transform:rotateX(18deg)_translateY(40px)] opacity-0',
            )}
          >
            <SampleLabel />
            <BrowserFrame>
              <DashboardMockup />
            </BrowserFrame>
            {/* Fade the bottom edge into the page */}
            <div className="from-ink-950 pointer-events-none absolute inset-x-0 bottom-0 h-24 rounded-b-[1.4rem] bg-linear-to-t to-transparent sm:h-32" />
          </div>
        </div>
      </Container>
    </section>
  );
}

function SampleLabel() {
  return (
    <div className="bg-ink-800 absolute -top-3 left-1/2 z-10 -translate-x-1/2 rounded-full px-3 py-1 text-[11px] font-medium whitespace-nowrap text-slate-300 ring-1 ring-white/10">
      Product preview · illustrative sample data
    </div>
  );
}

function BrowserFrame({ children }: { children: ReactNode }) {
  return (
    <div className="bg-ink-800/80 overflow-hidden rounded-[1.4rem] p-1.5 shadow-[0_60px_120px_-40px_rgb(0_0_0/0.9),0_0_0_1px_rgb(255_255_255/0.08)] ring-1 ring-white/[0.04] sm:p-2">
      <div className="flex items-center gap-3 px-3 pt-1.5 pb-3 sm:px-4">
        <span className="flex gap-1.5">
          <span className="size-2.5 rounded-full bg-[#ff5f57]/80" />
          <span className="size-2.5 rounded-full bg-[#febc2e]/80" />
          <span className="size-2.5 rounded-full bg-[#28c840]/80" />
        </span>
        <span className="mx-auto flex h-7 w-full max-w-xs items-center justify-center rounded-lg bg-black/30 text-[11px] text-slate-500 ring-1 ring-white/5">
          CivicTrack · Citizen dashboard
        </span>
        <span className="w-[42px]" />
      </div>
      <div className="bg-canvas overflow-hidden rounded-2xl">{children}</div>
    </div>
  );
}

function DashboardMockup() {
  return (
    <div className="flex text-slate-900">
      {/* Sidebar (desktop only) */}
      <aside className="hidden w-52 shrink-0 flex-col border-r border-slate-200/80 bg-white p-4 md:flex">
        <div className="flex items-center gap-2">
          <LogoMark className="size-7" />
          <span className="text-brand-950 text-sm font-semibold tracking-tight">CivicTrack</span>
        </div>
        <nav className="mt-6 space-y-0.5 text-[13px]">
          {[
            { icon: LayoutDashboard, label: 'Overview', active: true },
            { icon: FileText, label: 'My complaints' },
            { icon: Plus, label: 'Report an issue' },
          ].map(({ icon: Icon, label, active }) => (
            <span
              key={label}
              className={cn(
                'flex items-center gap-2.5 rounded-lg px-2.5 py-2',
                active ? 'bg-brand-50 text-brand-900 font-medium' : 'text-slate-500',
              )}
            >
              <Icon className="size-4" />
              {label}
            </span>
          ))}
        </nav>
        <div className="mt-auto flex items-center gap-2.5 rounded-xl bg-slate-50 p-2.5 ring-1 ring-slate-200/70">
          <span className="bg-brand-900 grid size-8 place-items-center rounded-full text-[11px] font-semibold text-white">
            AR
          </span>
          <div className="min-w-0">
            <p className="truncate text-[12px] font-medium">Asha Rao</p>
            <p className="text-[11px] text-slate-500">Citizen</p>
          </div>
        </div>
      </aside>

      {/* Main */}
      <div className="min-w-0 flex-1 p-4 sm:p-6">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-[12px] text-slate-500">Good morning</p>
            <p className="text-brand-950 text-lg font-semibold tracking-[-0.02em] sm:text-xl">
              Welcome back, Asha
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="hidden h-9 w-44 items-center gap-2 rounded-lg bg-white px-3 text-[12px] text-slate-400 ring-1 ring-slate-200 lg:flex">
              <Search className="size-3.5" /> Search complaints
            </span>
            <span className="hidden size-9 place-items-center rounded-lg bg-white ring-1 ring-slate-200 sm:grid">
              <Bell className="size-4 text-slate-500" />
            </span>
            <span className="bg-brand-900 flex h-9 items-center gap-1.5 rounded-lg px-3 text-[12px] font-medium text-white shadow-xs">
              <Plus className="size-3.5" /> Report issue
            </span>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
          {sampleStats.map((stat) => (
            <div
              key={stat.label}
              className="shadow-card rounded-xl bg-white p-3.5 ring-1 ring-slate-200/70 sm:p-4"
            >
              <p className="text-[11.5px] text-slate-500">{stat.label}</p>
              <p
                className={cn('mt-1 text-2xl font-semibold tracking-tight tabular-nums', stat.tone)}
              >
                {stat.value}
              </p>
            </div>
          ))}
        </div>

        <div className="shadow-card mt-4 overflow-hidden rounded-xl bg-white ring-1 ring-slate-200/70 sm:mt-5">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <p className="text-[13px] font-semibold">Recent complaints</p>
            <span className="hidden gap-1 text-[11px] sm:flex">
              {['All', 'Pending', 'In progress', 'Resolved'].map((f, i) => (
                <span
                  key={f}
                  className={cn(
                    'rounded-md px-2 py-1',
                    i === 0 ? 'bg-slate-900 text-white' : 'text-slate-500',
                  )}
                >
                  {f}
                </span>
              ))}
            </span>
          </div>
          <ul className="divide-y divide-slate-100">
            {sampleComplaints.map((c, i) => {
              const Icon = c.icon;
              return (
                <li
                  key={c.id}
                  className={cn('flex items-center gap-3 px-4 py-3', i >= 3 && 'max-sm:hidden')}
                >
                  <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-slate-50 ring-1 ring-slate-200/80">
                    <Icon className="size-4 text-slate-500" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-medium text-slate-900">{c.title}</p>
                    <p className="truncate text-[11.5px] text-slate-500">
                      <span className="font-mono">{c.id}</span>
                      <span className="hidden sm:inline"> · {c.area}</span>
                    </p>
                  </div>
                  <StatusBadge status={c.status} />
                  <span className="hidden w-20 text-right text-[11.5px] text-slate-400 md:block">
                    {c.updated}
                  </span>
                  <ChevronRight className="hidden size-4 text-slate-300 sm:block" />
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </div>
  );
}
