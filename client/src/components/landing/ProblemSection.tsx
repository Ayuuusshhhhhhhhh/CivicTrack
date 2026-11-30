import { Construction, Droplets, Lightbulb, Trash2, Waves, type LucideIcon } from 'lucide-react';
import { Container } from '@/components/ui/Container';
import { cn } from '@/lib/cn';
import { Reveal } from './Reveal';
import { SectionHeading } from './SectionHeading';
import { SpotlightCard } from './SpotlightCard';

interface Problem {
  icon: LucideIcon;
  title: string;
  body: string;
  /** The real department this category is routed to in CivicTrack. */
  department: string;
  accent: string;
  span: string;
}

const problems: Problem[] = [
  {
    icon: Construction,
    title: 'Potholes and damaged roads',
    body: 'Craters that crack wheels, slow buses and turn every monsoon commute into a hazard.',
    department: 'Roads and Infrastructure',
    accent: 'text-amber-300 bg-amber-400/10 ring-amber-300/20',
    span: 'lg:col-span-3',
  },
  {
    icon: Trash2,
    title: 'Overflowing garbage',
    body: 'Missed pickups that spill onto pavements, block drains and attract stray animals.',
    department: 'Sanitation',
    accent: 'text-lime-300 bg-lime-400/10 ring-lime-300/20',
    span: 'lg:col-span-3',
  },
  {
    icon: Lightbulb,
    title: 'Broken streetlights',
    body: 'Dark stretches that make evening walks feel unsafe for everyone.',
    department: 'Electrical',
    accent: 'text-yellow-200 bg-yellow-300/10 ring-yellow-200/20',
    span: 'lg:col-span-2',
  },
  {
    icon: Droplets,
    title: 'Water leakage',
    body: 'Burst pipes that waste thousands of litres while taps nearby run dry.',
    department: 'Water Supply',
    accent: 'text-cyan-300 bg-cyan-400/10 ring-cyan-300/20',
    span: 'lg:col-span-2',
  },
  {
    icon: Waves,
    title: 'Blocked drainage',
    body: 'Clogged channels that flood streets after a single heavy shower.',
    department: 'Drainage',
    accent: 'text-sky-300 bg-sky-400/10 ring-sky-300/20',
    span: 'sm:col-span-2 lg:col-span-2',
  },
];

export function ProblemSection() {
  return (
    <section aria-labelledby="problem-title" className="relative py-20 sm:py-28">
      <Container>
        <SectionHeading
          id="problem-title"
          eyebrow="The problem"
          title={
            <>
              The problems everyone walks past.
              <span className="text-slate-500"> Nobody knows who to tell.</span>
            </>
          }
          description="Every neighbourhood has them. Reporting usually means a phone line, a paper form or a social media post that disappears, with no way to know if anyone is working on it."
        />

        <ul className="mt-16 grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
          {problems.map((problem, i) => (
            <Reveal as="li" key={problem.title} delay={i * 80} className={problem.span}>
              <ProblemCard problem={problem} />
            </Reveal>
          ))}
        </ul>
      </Container>
    </section>
  );
}

function ProblemCard({ problem }: { problem: Problem }) {
  const Icon = problem.icon;
  return (
    <SpotlightCard className="flex h-full flex-col p-6 sm:p-7">
      <span
        className={cn(
          'grid size-11 place-items-center rounded-xl ring-1 transition-transform duration-500 ring-inset group-hover/card:scale-110',
          problem.accent,
        )}
      >
        <Icon className="size-5" aria-hidden />
      </span>
      <h3 className="mt-6 text-lg font-semibold tracking-[-0.015em] text-white">{problem.title}</h3>
      <p className="mt-2 text-[15px] leading-relaxed text-slate-400">{problem.body}</p>
      <p className="mt-auto pt-6 text-xs text-slate-500">
        Routed to <span className="text-slate-300">{problem.department}</span>
      </p>
    </SpotlightCard>
  );
}
