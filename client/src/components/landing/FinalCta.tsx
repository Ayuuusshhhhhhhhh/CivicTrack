import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router';
import { ButtonLink } from '@/components/ui/Button';
import { buttonClasses } from '@/components/ui/buttonStyles';
import { Container } from '@/components/ui/Container';
import { LogoMark } from '@/components/ui/Logo';
import { Reveal } from './Reveal';
import { useReportDestination } from './useReportDestination';

export function FinalCta() {
  const destination = useReportDestination();

  return (
    <section aria-labelledby="cta-title" className="relative py-20 sm:py-28">
      <Container>
        <Reveal>
          <div className="relative isolate overflow-hidden rounded-[2rem] px-6 py-16 text-center ring-1 ring-white/10 sm:px-12 sm:py-24">
            {/* Lighting */}
            <div aria-hidden className="bg-ink-900 absolute inset-0 -z-10" />
            <div
              aria-hidden
              className="animate-drift absolute -top-1/2 left-1/2 -z-10 size-[44rem] -translate-x-1/2 rounded-full bg-teal-400/[0.18] blur-[100px]"
            />
            <div aria-hidden className="bg-grid absolute inset-0 -z-10 opacity-70" />
            <div
              aria-hidden
              className="absolute inset-x-0 top-0 -z-10 h-px bg-linear-to-r from-transparent via-teal-200/60 to-transparent"
            />

            <LogoMark className="mx-auto size-12 drop-shadow-[0_0_24px_rgb(45_212_191/0.45)]" />
            <h2
              id="cta-title"
              className="mx-auto mt-8 max-w-3xl text-[2.25rem] leading-[1.05] font-semibold tracking-[-0.04em] text-balance text-white sm:text-6xl"
            >
              Better communities start with{' '}
              <span className="text-gradient-accent">being heard.</span>
            </h2>
            <p className="mx-auto mt-6 max-w-xl text-base leading-relaxed text-slate-300 sm:text-lg">
              Be part of a smarter, more transparent approach to civic problem-solving.
            </p>
            <div className="mt-10 flex flex-col justify-center gap-3 sm:flex-row">
              <ButtonLink
                to={destination.to}
                size="lg"
                iconRight={
                  <ArrowRight className="size-4 transition-transform duration-300 group-hover/button:translate-x-0.5" />
                }
              >
                {destination.signedIn ? 'Go to my workspace' : 'Get Started'}
              </ButtonLink>
              {!destination.signedIn ? (
                <Link to="/login" className={buttonClasses('secondary', 'lg')}>
                  I already have an account
                </Link>
              ) : null}
            </div>
          </div>
        </Reveal>
      </Container>
    </section>
  );
}
