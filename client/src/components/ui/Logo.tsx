import { useId } from 'react';
import { Link } from 'react-router';
import { cn } from '@/lib/cn';

/**
 * CivicTrack mark: a location pin with a check inside, the product's core
 * promise (a reported place that gets resolved). Same geometry as the favicon.
 */
export function LogoMark({ className }: { className?: string }) {
  // Unique gradient IDs: the logo appears in both nav and footer.
  const id = useId();
  return (
    <svg viewBox="0 0 32 32" fill="none" className={cn('size-8', className)} aria-hidden>
      <defs>
        <linearGradient id={`${id}-bg`} x1="0" y1="0" x2="32" y2="32">
          <stop offset="0" stopColor="#13274d" />
          <stop offset="1" stopColor="#070d1c" />
        </linearGradient>
        <linearGradient id={`${id}-pin`} x1="9" y1="6" x2="23" y2="26">
          <stop offset="0" stopColor="#5eead4" />
          <stop offset="1" stopColor="#22d3ee" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="9" fill={`url(#${id}-bg)`} />
      <rect x="0.5" y="0.5" width="31" height="31" rx="8.5" stroke="white" strokeOpacity="0.12" />
      <path
        d="M16 6.5c-3.9 0-7 3.05-7 6.83C9 18.4 16 25.5 16 25.5s7-7.1 7-12.17C23 9.55 19.9 6.5 16 6.5Z"
        stroke={`url(#${id}-pin)`}
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path
        d="m12.9 13.4 2.2 2.2 4-4"
        stroke="#fff"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

interface LogoProps {
  tone?: 'dark' | 'light';
  className?: string;
}

/** Logo linking home. `tone` is the background it sits on. */
export function Logo({ tone = 'dark', className }: LogoProps) {
  return (
    <Link
      to="/"
      className={cn('inline-flex items-center gap-2.5 rounded-lg', className)}
      aria-label="CivicTrack home"
    >
      <LogoMark />
      <span
        className={cn(
          'text-[17px] font-semibold tracking-tight',
          tone === 'dark' ? 'text-white' : 'text-brand-950',
        )}
      >
        Civic<span className={tone === 'dark' ? 'text-teal-300' : 'text-teal-600'}>Track</span>
      </span>
    </Link>
  );
}
