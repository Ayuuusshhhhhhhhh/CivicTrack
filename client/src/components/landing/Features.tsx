import {
  Building2,
  Camera,
  Fingerprint,
  History,
  LayoutDashboard,
  ListChecks,
  ShieldCheck,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { Container } from '@/components/ui/Container';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { cn } from '@/lib/cn';
import { DEPARTMENT_LABELS, type Department } from '@/types/complaint';
import { Reveal } from './Reveal';
import { SectionHeading } from './SectionHeading';
import { SpotlightCard } from './SpotlightCard';

interface Feature {
  icon: LucideIcon;
  title: string;
  body: string;
  wide?: boolean;
  visual?: ReactNode;
}

const features: Feature[] = [
  {
    icon: Fingerprint,
    title: 'Unique complaint tracking IDs',
    body: 'Every report receives its own reference the moment it is submitted, so it can always be found and followed up.',
    wide: true,
    visual: <TrackingIdVisual />,
  },
  {
    icon: Zap,
    title: 'Easy complaint reporting',
    body: 'Title, category, address, description. A short, guided form with clear validation.',
  },
  {
    icon: Camera,
    title: 'Photo-based submissions',
    body: 'Attach a photo so authorities see exactly what you saw, with no long explanation needed.',
  },
  {
    icon: LayoutDashboard,
    title: 'Dedicated citizen dashboard',
    body: 'All your reports in one place: search, filter by status and open the full history.',
  },
  {
    icon: ShieldCheck,
    title: 'Administrative management',
    body: 'A separate workspace where officials review, filter and act on every complaint.',
  },
  {
    icon: ListChecks,
    title: 'Transparent status updates',
    body: 'Pending, In Progress, Resolved or Rejected. Each change can carry a remark explaining why.',
    wide: true,
    visual: <StatusVisual />,
  },
  {
    icon: Building2,
    title: 'Department assignment',
    body: 'Complaints go to the team responsible, from Roads and Infrastructure to Water Supply.',
    wide: true,
    visual: <DepartmentVisual />,
  },
  {
    icon: History,
    title: 'Complaint history and accountability',
    body: 'Every status change is recorded with who made it and when. Records are kept, not quietly deleted.',
    wide: true,
    visual: <HistoryVisual />,
  },
];

export function Features() {
  return (
    <section id="features" aria-labelledby="features-title" className="relative py-20 sm:py-28">
      <Container>
        <SectionHeading
          id="features-title"
          eyebrow="Platform features"
          title="Everything a report needs to get resolved."
          description="Built around one idea: a citizen should never have to wonder what happened to their complaint."
        />

        <ul className="mt-16 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {features.map((feature, i) => (
            <Reveal
              as="li"
              key={feature.title}
              delay={(i % 4) * 80}
              className={cn(feature.wide && 'md:col-span-2')}
            >
              <FeatureCard feature={feature} />
            </Reveal>
          ))}
        </ul>
      </Container>
    </section>
  );
}

function FeatureCard({ feature }: { feature: Feature }) {
  const Icon = feature.icon;
  return (
    <SpotlightCard
      className={cn(
        'flex h-full flex-col gap-6 p-6 sm:p-7',
        feature.wide && 'sm:flex-row sm:items-center sm:gap-8',
      )}
    >
      <div className={cn('flex flex-col', feature.wide && 'sm:flex-1')}>
        <span className="grid size-10 place-items-center rounded-xl bg-linear-to-b from-teal-300/20 to-teal-300/5 ring-1 ring-teal-300/25 ring-inset">
          <Icon className="size-[18px] text-teal-200" aria-hidden />
        </span>
        <h3 className="mt-5 text-[17px] font-semibold tracking-[-0.015em] text-white">
          {feature.title}
        </h3>
        <p className="mt-2 text-[14.5px] leading-relaxed text-slate-400">{feature.body}</p>
      </div>
      {feature.visual ? (
        <div className="sm:w-[46%] sm:shrink-0" aria-hidden>
          {feature.visual}
        </div>
      ) : null}
    </SpotlightCard>
  );
}

/* Small, honest product visuals (sample values only). */

function TrackingIdVisual() {
  return (
    <div className="rounded-2xl bg-black/30 p-4 ring-1 ring-white/[0.06]">
      <p className="text-[10px] tracking-[0.2em] text-slate-500 uppercase">Tracking ID</p>
      <p className="mt-1.5 font-mono text-xl font-medium tracking-tight text-white sm:text-[22px]">
        CIV-<span className="text-slate-400">2026</span>-
        <span className="text-teal-200">000148</span>
      </p>
      <div className="mt-3 flex gap-1.5 text-[10px] text-slate-500">
        <span className="rounded bg-white/[0.04] px-1.5 py-0.5 ring-1 ring-white/[0.06]">
          prefix
        </span>
        <span className="rounded bg-white/[0.04] px-1.5 py-0.5 ring-1 ring-white/[0.06]">year</span>
        <span className="rounded bg-teal-300/10 px-1.5 py-0.5 text-teal-200/80 ring-1 ring-teal-300/20">
          sequence
        </span>
      </div>
    </div>
  );
}

function StatusVisual() {
  return (
    <div className="grid grid-cols-2 gap-2">
      {(['pending', 'in_progress', 'resolved', 'rejected'] as const).map((status) => (
        <div
          key={status}
          className="flex items-center justify-center rounded-xl bg-black/25 py-3 ring-1 ring-white/[0.06] transition-transform duration-500 group-hover/card:scale-[1.02]"
        >
          <StatusBadge status={status} tone="dark" />
        </div>
      ))}
    </div>
  );
}

function DepartmentVisual() {
  const shown: Department[] = ['roads_infrastructure', 'sanitation', 'electrical', 'water_supply'];
  return (
    <ul className="space-y-1.5">
      {shown.map((dept, i) => (
        <li
          key={dept}
          className={cn(
            'flex items-center justify-between rounded-lg px-3 py-2 text-[12.5px] ring-1',
            i === 0
              ? 'bg-indigo-400/10 text-indigo-100 ring-indigo-300/25'
              : 'bg-black/20 text-slate-400 ring-white/[0.05]',
          )}
        >
          {DEPARTMENT_LABELS[dept]}
          {i === 0 ? <span className="text-[10px] text-indigo-300">Assigned</span> : null}
        </li>
      ))}
    </ul>
  );
}

function HistoryVisual() {
  const entries = [
    { label: 'Submitted by citizen', time: '09:14', tone: 'bg-amber-400' },
    { label: 'In Progress · admin', time: '11:02', tone: 'bg-indigo-400' },
    { label: 'Resolved · admin', time: 'Next day', tone: 'bg-emerald-400' },
  ];
  return (
    <ol className="relative space-y-3 pl-5 before:absolute before:top-1.5 before:bottom-1.5 before:left-[5px] before:w-px before:bg-white/10">
      {entries.map((entry) => (
        <li key={entry.label} className="relative flex items-center justify-between gap-3">
          <span
            className={cn(
              'ring-ink-850 absolute top-1/2 -left-5 size-[11px] -translate-y-1/2 rounded-full ring-4',
              entry.tone,
            )}
          />
          <span className="text-[12.5px] text-slate-300">{entry.label}</span>
          <span className="font-mono text-[11px] text-slate-500">{entry.time}</span>
        </li>
      ))}
    </ol>
  );
}
