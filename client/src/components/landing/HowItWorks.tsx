import {
  Building2,
  Camera,
  CheckCircle2,
  MapPin,
  Radar,
  Send,
  type LucideIcon,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { Container } from '@/components/ui/Container';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { useInView } from '@/hooks/useInView';
import { cn } from '@/lib/cn';
import { Reveal } from './Reveal';
import { SectionHeading } from './SectionHeading';

interface Step {
  number: string;
  icon: LucideIcon;
  title: string;
  body: string;
  preview: ReactNode;
}

const steps: Step[] = [
  {
    number: '01',
    icon: Send,
    title: 'Report',
    body: 'Citizens submit an issue with its description, location and photo, in under a minute.',
    preview: (
      <div className="flex items-center gap-2.5">
        <span className="grid size-9 place-items-center rounded-lg bg-white/[0.05] ring-1 ring-white/10">
          <Camera className="size-4 text-slate-300" aria-hidden />
        </span>
        <div className="min-w-0 text-left">
          <p className="truncate text-[13px] text-white">Overflowing bin, Lane 3</p>
          <p className="flex items-center gap-1 text-[11px] text-slate-500">
            <MapPin className="size-3" aria-hidden /> Sector 2 · Garbage
          </p>
        </div>
      </div>
    ),
  },
  {
    number: '02',
    icon: Radar,
    title: 'Track',
    body: 'Every report gets a unique ID. Follow its status and progress at any time.',
    preview: (
      <div className="flex items-center justify-between gap-3">
        <span className="font-mono text-[12px] whitespace-nowrap text-teal-200">
          CIV-2026-000212
        </span>
        <StatusBadge status="in_progress" tone="dark" />
      </div>
    ),
  },
  {
    number: '03',
    icon: CheckCircle2,
    title: 'Resolve',
    body: 'Municipal authorities review, assign and resolve reports, with remarks you can read.',
    preview: (
      <div className="flex items-center justify-between gap-3">
        <span className="flex items-center gap-1.5 text-[12px] text-slate-300">
          <Building2 className="size-3.5 text-indigo-300" aria-hidden /> Sanitation
        </span>
        <StatusBadge status="resolved" tone="dark" />
      </div>
    ),
  },
];

export function HowItWorks() {
  // The connecting line draws itself once the steps scroll into view.
  const [lineRef, lineVisible] = useInView<HTMLDivElement>({ threshold: 0.3 });

  return (
    <section
      id="how-it-works"
      aria-labelledby="how-title"
      className="relative overflow-hidden py-20 sm:py-28"
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-1/2 -z-10 h-[30rem] -translate-y-1/2 bg-[radial-gradient(50%_50%_at_50%_50%,rgb(45_212_191/0.07),transparent)]"
      />
      <Container>
        <SectionHeading
          id="how-title"
          eyebrow="How CivicTrack works"
          title="From pothole to fixed, in three steps."
          description="One shared record connects the person who spotted the problem with the team that fixes it."
        />

        <div ref={lineRef} className="relative mt-16 sm:mt-20">
          {/* Connector: horizontal on desktop, vertical on mobile */}
          <div
            aria-hidden
            className="absolute top-[2.75rem] right-[16.66%] left-[16.66%] hidden h-px bg-white/[0.08] lg:block"
          >
            <div
              className={cn(
                'h-full origin-left bg-linear-to-r from-teal-300 via-cyan-300 to-indigo-300 transition-transform duration-[1600ms] ease-(--ease-out-expo)',
                lineVisible ? 'scale-x-100' : 'scale-x-0',
              )}
            />
          </div>
          <div
            aria-hidden
            className="absolute top-8 bottom-8 left-[2.75rem] w-px bg-white/[0.08] lg:hidden"
          >
            <div
              className={cn(
                'w-full origin-top bg-linear-to-b from-teal-300 via-cyan-300 to-indigo-300 transition-transform duration-[1600ms] ease-(--ease-out-expo)',
                lineVisible ? 'h-full scale-y-100' : 'h-full scale-y-0',
              )}
            />
          </div>

          <ol className="relative grid gap-10 lg:grid-cols-3 lg:gap-8">
            {steps.map((step, i) => (
              <Reveal as="li" key={step.title} delay={200 + i * 220}>
                <StepItem step={step} />
              </Reveal>
            ))}
          </ol>
        </div>
      </Container>
    </section>
  );
}

function StepItem({ step }: { step: Step }) {
  const Icon = step.icon;
  return (
    <div className="flex gap-6 lg:flex-col lg:items-center lg:text-center">
      <span className="relative grid size-[5.5rem] shrink-0 place-items-center">
        <span className="bg-ink-950 absolute inset-0 rounded-full" />
        <span className="absolute inset-0 rounded-full bg-linear-to-b from-white/10 to-white/[0.02] ring-1 ring-white/10" />
        <span className="absolute inset-3 rounded-full bg-teal-400/10 ring-1 ring-teal-300/25" />
        <Icon className="relative size-6 text-teal-200" aria-hidden />
        <span className="bg-ink-800 absolute -top-1 -right-1 rounded-full px-2 py-0.5 font-mono text-[10px] text-slate-400 ring-1 ring-white/10">
          {step.number}
        </span>
      </span>

      <div className="min-w-0 flex-1 lg:mt-7">
        <h3 className="text-2xl font-semibold tracking-[-0.025em] text-white">{step.title}</h3>
        <p className="mt-2 max-w-sm text-[15px] leading-relaxed text-slate-400 lg:mx-auto">
          {step.body}
        </p>
        <div
          className="glass bg-ink-800/40 mt-5 max-w-sm rounded-2xl px-4 py-3 lg:mx-auto"
          aria-hidden
        >
          {step.preview}
        </div>
      </div>
    </div>
  );
}
