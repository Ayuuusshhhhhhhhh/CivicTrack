import { ArrowRight, Camera, Fingerprint, History } from 'lucide-react';
import type { CSSProperties } from 'react';
import { ButtonLink } from '@/components/ui/Button';
import { buttonClasses } from '@/components/ui/buttonStyles';
import { Container } from '@/components/ui/Container';
import { useReportDestination } from '@/components/landing/useReportDestination';
import { Eyebrow } from '../SectionHeading';
import { ResolvedCard, StatusCard, SubmittedCard } from './FloatingCards';
import { MapBackdrop, MapPinMarker } from './MapBackdrop';
import { PhoneMockup } from './PhoneMockup';

/** Staggered entrance: each element starts `ms` after page load. */
const enter = (ms: number): CSSProperties => ({ animationDelay: `${ms}ms` });

const highlights = [
  { icon: Fingerprint, label: 'Unique tracking ID' },
  { icon: Camera, label: 'Photo evidence' },
  { icon: History, label: 'Every status change recorded' },
];

export function Hero() {
  const report = useReportDestination();

  return (
    <section
      id="top"
      aria-labelledby="hero-title"
      className="relative isolate overflow-hidden pt-28 pb-16 sm:pt-36 sm:pb-24 xl:pt-40 xl:pb-28"
    >
      <HeroBackground />

      <Container className="grid items-center gap-14 lg:grid-cols-[1.1fr_1fr] lg:gap-4 xl:grid-cols-[1.18fr_1fr] xl:gap-8">
        {/* Copy */}
        <div className="mx-auto max-w-2xl text-center lg:mx-0 lg:max-w-none lg:text-left">
          <div className="animate-rise-in" style={enter(0)}>
            <Eyebrow>Introducing CivicTrack</Eyebrow>
          </div>

          <h1
            id="hero-title"
            className="mt-7 text-[2.65rem] leading-[1.02] font-semibold tracking-[-0.045em] text-white sm:text-6xl lg:text-[2.9rem] xl:text-[3.6rem] 2xl:text-[4.25rem]"
          >
            <span className="animate-rise-in block" style={enter(100)}>
              Old civic problems.
            </span>
            <span
              className="animate-rise-in text-gradient-accent block pb-1 lg:whitespace-nowrap"
              style={enter(220)}
            >
              A smarter way forward.
            </span>
          </h1>

          <p
            className="animate-rise-in mt-6 text-lg font-medium tracking-[-0.01em] text-slate-200 sm:text-xl"
            style={enter(340)}
          >
            A modern solution to age-old public problems.
          </p>

          <p
            className="animate-rise-in mx-auto mt-4 max-w-xl text-[15px] leading-relaxed text-pretty text-slate-400 sm:text-base xl:mx-0"
            style={enter(440)}
          >
            Report civic issues, track their progress and help build cleaner, safer and
            better-connected communities. CivicTrack brings citizens and municipal authorities
            together through one transparent platform.
          </p>

          <div
            className="animate-rise-in mt-9 flex flex-col gap-3 sm:flex-row sm:justify-center lg:justify-start"
            style={enter(560)}
          >
            <ButtonLink
              to={report.to}
              size="lg"
              iconRight={
                <ArrowRight className="size-4 transition-transform duration-300 group-hover/button:translate-x-0.5" />
              }
            >
              Report an Issue
            </ButtonLink>
            <a href="#how-it-works" className={buttonClasses('secondary', 'lg')}>
              Explore How It Works
            </a>
          </div>

          <ul
            className="animate-rise-in mt-10 flex flex-wrap justify-center gap-x-6 gap-y-3 text-[13px] text-slate-400 lg:justify-start"
            style={enter(680)}
          >
            {highlights.map(({ icon: Icon, label }) => (
              <li key={label} className="flex items-center gap-2">
                <Icon className="size-4 text-teal-300/80" aria-hidden />
                {label}
              </li>
            ))}
          </ul>
        </div>

        {/* Product composition */}
        <HeroVisual />
      </Container>
    </section>
  );
}

function HeroBackground() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 -z-10">
      <div className="absolute inset-0 bg-[radial-gradient(120%_80%_at_50%_-10%,#0d1a36_0%,var(--color-ink-950)_60%)]" />
      <div className="bg-grid absolute inset-0 opacity-60" />
      {/* Slow-drifting light */}
      <div className="animate-drift absolute -top-40 right-[-10%] size-[46rem] rounded-full bg-teal-500/[0.13] blur-[120px]" />
      <div className="animate-drift absolute top-20 -left-40 size-[34rem] rounded-full bg-indigo-500/[0.10] blur-[120px] [animation-delay:-9s]" />
      <div className="animate-drift absolute bottom-[-20%] left-1/3 size-[38rem] rounded-full bg-cyan-500/[0.07] blur-[130px] [animation-delay:-4s]" />
      {/* Horizon line under the hero */}
      <div className="absolute inset-x-0 bottom-0 h-px bg-linear-to-r from-transparent via-teal-300/30 to-transparent" />
    </div>
  );
}

function HeroVisual() {
  return (
    <figure className="relative mx-auto w-full max-w-[560px]">
      <figcaption className="sr-only">
        Illustration of the CivicTrack mobile app: a report form for a pothole with a photo and
        location attached, next to cards showing a tracking ID, an In Progress status assigned to
        Roads and Infrastructure, and a resolved streetlight report. Sample content.
      </figcaption>

      <div className="relative h-[470px] sm:h-[600px] lg:h-[540px] xl:h-[650px]">
        {/* Halo, orbit rings and map */}
        <div
          aria-hidden
          className="absolute top-[44%] left-1/2 size-[300px] -translate-1/2 rounded-full bg-teal-400/25 blur-[80px] sm:size-[420px]"
        />
        <div
          aria-hidden
          className="absolute top-[44%] left-1/2 size-[420px] -translate-1/2 rounded-full border border-white/[0.06] sm:size-[560px]"
        />
        <div
          aria-hidden
          className="absolute top-[44%] left-1/2 hidden size-[720px] -translate-1/2 rounded-full border border-dashed border-white/[0.05] sm:block"
        />
        <MapBackdrop className="animate-fade-in absolute top-[44%] left-1/2 size-[560px] -translate-1/2 sm:size-[760px]" />

        <div className="animate-rise-in" style={enter(1200)}>
          <MapPinMarker
            className="top-[18%] left-[6%] hidden sm:flex"
            tone="indigo"
            label="Sector 7"
          />
          <MapPinMarker className="top-[64%] right-[4%] hidden sm:flex" tone="emerald" />
          <MapPinMarker className="top-[6%] right-[1%]" tone="teal" label="Bus Stop 14" />
        </div>

        {/* Phone: positioned + scaled on the outer box, entrance on the
            middle box, gentle float on the inner box. */}
        <div className="absolute top-0 left-1/2 origin-top -translate-x-1/2 scale-[0.74] sm:scale-[0.93] lg:scale-[0.82] xl:scale-100">
          <div className="animate-rise-in" style={enter(260)}>
            <div className="animate-float-slower">
              <PhoneMockup />
            </div>
          </div>
        </div>

        {/* Floating product cards */}
        <div
          className="animate-rise-in absolute top-[13%] -left-2 z-10 max-sm:origin-left max-sm:scale-[0.86] sm:top-[15%] sm:-left-4 xl:-left-10"
          style={enter(820)}
        >
          <SubmittedCard />
        </div>
        <div
          className="animate-rise-in absolute -right-2 bottom-[13%] z-10 max-sm:origin-right max-sm:scale-[0.86] sm:top-[58%] sm:-right-4 sm:bottom-auto xl:-right-10"
          style={enter(980)}
        >
          <StatusCard />
        </div>
        <div
          className="animate-rise-in absolute bottom-[7%] left-[2%] z-10 hidden sm:block xl:-left-4"
          style={enter(1140)}
        >
          <ResolvedCard />
        </div>
      </div>

      <p
        className="animate-rise-in relative mt-3 text-center text-[11px] tracking-wide text-slate-500"
        style={enter(1300)}
        aria-hidden
      >
        Illustrative product preview · sample data
      </p>
    </figure>
  );
}
