import { Eye, Scale, Users } from 'lucide-react';
import { Container } from '@/components/ui/Container';
import { useCountUp } from '@/hooks/useCountUp';
import { useInView } from '@/hooks/useInView';
import { PLATFORM_FACTS } from '@/types/complaint';
import { Reveal } from './Reveal';
import { Eyebrow } from './SectionHeading';

/**
 * About + platform facts. The counters describe how CivicTrack is built
 * (counted from the real category/department/status lists), not usage
 * statistics, and the caption says so.
 */
const facts = [
  {
    value: PLATFORM_FACTS.categories,
    label: 'Issue categories',
    detail: 'From potholes to drainage',
  },
  {
    value: PLATFORM_FACTS.departments,
    label: 'Municipal departments',
    detail: 'Each report routed to one',
  },
  { value: PLATFORM_FACTS.statuses, label: 'Clear status stages', detail: 'Pending to Resolved' },
  { value: 1, label: 'Tracking ID per report', detail: 'Unique, permanent, searchable' },
];

const principles = [
  { icon: Eye, title: 'Transparent', body: 'Citizens see the same status the authorities see.' },
  {
    icon: Scale,
    title: 'Accountable',
    body: 'Every change is recorded with who made it and when.',
  },
  {
    icon: Users,
    title: 'Shared',
    body: 'One record connecting residents and the people who fix things.',
  },
];

export function About() {
  return (
    <section id="about" aria-labelledby="about-title" className="relative py-20 sm:py-28">
      <Container className="grid gap-16 lg:grid-cols-[1fr_1.05fr] lg:gap-20">
        <div>
          <Reveal>
            <Eyebrow>About CivicTrack</Eyebrow>
          </Reveal>
          <Reveal delay={80}>
            <h2
              id="about-title"
              className="mt-5 text-[2rem] leading-[1.08] font-semibold tracking-[-0.035em] text-balance text-white sm:text-5xl"
            >
              Built for the gap between a complaint and a fix.
            </h2>
          </Reveal>
          <Reveal delay={160}>
            <p className="mt-6 max-w-xl text-base leading-relaxed text-slate-400 sm:text-lg">
              Most civic problems aren't hard to fix. They're hard to report, easy to lose and
              impossible to follow. CivicTrack gives every report a permanent record that the
              citizen and the municipality share, from the first photo to the final remark.
            </p>
          </Reveal>

          <ul className="mt-10 space-y-5">
            {principles.map(({ icon: Icon, title, body }, i) => (
              <Reveal as="li" key={title} delay={240 + i * 80} className="flex gap-4">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-white/[0.04] ring-1 ring-white/10">
                  <Icon className="size-[18px] text-teal-200" aria-hidden />
                </span>
                <div>
                  <p className="font-medium text-white">{title}</p>
                  <p className="text-[15px] text-slate-400">{body}</p>
                </div>
              </Reveal>
            ))}
          </ul>
        </div>

        <div className="lg:pt-14">
          <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-3xl bg-white/[0.07] ring-1 ring-white/[0.08]">
            {facts.map((fact, i) => (
              <Fact key={fact.label} {...fact} delay={i * 90} />
            ))}
          </dl>
          <p className="mt-4 text-center text-xs text-slate-500 lg:text-left">
            These figures describe how the platform is built, not usage statistics.
          </p>
        </div>
      </Container>
    </section>
  );
}

function Fact({
  value,
  label,
  detail,
  delay,
}: {
  value: number;
  label: string;
  detail: string;
  delay: number;
}) {
  const [ref, inView] = useInView<HTMLDivElement>({ threshold: 0.4 });
  const shown = useCountUp(value, inView, 1200 + delay);

  return (
    <div ref={ref} className="bg-ink-900 p-6 sm:p-8">
      <dt className="sr-only">{label}</dt>
      <dd>
        {/* Screen readers get the final value; the animated digits are visual only. */}
        <span className="sr-only">{value}</span>
        <span
          className="block text-5xl font-semibold tracking-[-0.04em] text-white tabular-nums sm:text-6xl"
          aria-hidden
        >
          {shown}
        </span>
        <span className="mt-3 block text-[15px] font-medium text-slate-200" aria-hidden>
          {label}
        </span>
        <span className="mt-1 block text-[13px] text-slate-500">{detail}</span>
      </dd>
    </div>
  );
}
