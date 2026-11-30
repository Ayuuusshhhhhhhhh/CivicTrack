import { cn } from '@/lib/cn';

/**
 * Stylised city map behind the phone: a few streets, a river, block
 * outlines and a dashed "route", fading out at the edges. Pure SVG.
 */
export function MapBackdrop({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 640 640"
      fill="none"
      className={cn(
        'pointer-events-none [mask-image:radial-gradient(circle_at_50%_48%,black_20%,transparent_68%)]',
        className,
      )}
      aria-hidden
    >
      {/* River */}
      <path
        d="M-20 470C90 430 150 500 260 460S430 360 520 390 640 420 680 400"
        stroke="rgb(34 211 238 / 0.16)"
        strokeWidth="26"
        strokeLinecap="round"
      />
      {/* Main roads */}
      <g stroke="rgb(148 163 184 / 0.22)" strokeWidth="1.5">
        <path d="M0 160h640M0 300h640M0 560h640" />
        <path d="M120 0v640M330 0v640M520 0v640" />
        <path d="M0 40 640 610" strokeOpacity="0.6" />
      </g>
      {/* Side streets */}
      <g stroke="rgb(148 163 184 / 0.1)" strokeWidth="1">
        <path d="M0 90h640M0 230h640M0 380h640M0 500h640" />
        <path d="M50 0v640M200 0v640M260 0v640M420 0v640M590 0v640" />
      </g>
      {/* Blocks */}
      <g fill="rgb(255 255 255 / 0.025)" stroke="rgb(255 255 255 / 0.05)">
        <rect x="132" y="172" width="58" height="48" rx="6" />
        <rect x="342" y="172" width="68" height="48" rx="6" />
        <rect x="430" y="240" width="80" height="50" rx="6" />
        <rect x="132" y="312" width="58" height="58" rx="6" />
        <rect x="210" y="100" width="44" height="50" rx="6" />
        <rect x="530" y="172" width="50" height="118" rx="6" />
      </g>
      {/* Route between two reports */}
      <path
        d="M120 300H330V160H520"
        stroke="rgb(45 212 191 / 0.55)"
        strokeWidth="2"
        strokeDasharray="6 8"
        strokeLinecap="round"
        className="animate-dash"
      />
    </svg>
  );
}

interface PinProps {
  className?: string;
  tone?: 'teal' | 'indigo' | 'emerald';
  label?: string;
}

const pinTones = {
  teal: {
    dot: 'bg-teal-300',
    ring: 'bg-teal-300/50',
    glow: 'shadow-[0_0_24px_4px_rgb(45_212_191/0.45)]',
  },
  indigo: {
    dot: 'bg-indigo-300',
    ring: 'bg-indigo-300/50',
    glow: 'shadow-[0_0_24px_4px_rgb(129_140_248/0.4)]',
  },
  emerald: {
    dot: 'bg-emerald-300',
    ring: 'bg-emerald-300/50',
    glow: 'shadow-[0_0_24px_4px_rgb(110_231_183/0.35)]',
  },
};

/** A pulsing location marker, optionally with a small label chip. */
export function MapPinMarker({ className, tone = 'teal', label }: PinProps) {
  const t = pinTones[tone];
  return (
    <div
      className={cn('pointer-events-none absolute flex items-center gap-2', className)}
      aria-hidden
    >
      <span className="relative grid size-3.5 place-items-center">
        <span className={cn('animate-pulse-ring absolute inset-0 rounded-full', t.ring)} />
        <span
          className={cn(
            'animate-pulse-ring absolute inset-0 rounded-full [animation-delay:1.3s]',
            t.ring,
          )}
        />
        <span className={cn('ring-ink-950 relative size-3 rounded-full ring-2', t.dot, t.glow)} />
      </span>
      {label ? (
        <span className="bg-ink-900/80 rounded-md px-1.5 py-0.5 text-[10px] font-medium text-slate-300 ring-1 ring-white/10 backdrop-blur">
          {label}
        </span>
      ) : null}
    </div>
  );
}
