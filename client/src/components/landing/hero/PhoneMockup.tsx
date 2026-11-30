import {
  ArrowRight,
  BatteryFull,
  Camera,
  Check,
  ChevronLeft,
  Construction,
  Droplets,
  Lightbulb,
  MapPin,
  SignalHigh,
  Trash2,
  Waves,
  Wifi,
} from 'lucide-react';
import { LogoMark } from '@/components/ui/Logo';
import { cn } from '@/lib/cn';

/**
 * A realistic phone showing CivicTrack's "Report an issue" screen.
 * Rendered at a fixed 300x620 size; the parent scales it per breakpoint.
 * The screen uses the light product theme so it reads as the real app.
 * Purely decorative: aria-hidden, with a text description in the Hero.
 */
const categories = [
  { label: 'Pothole', icon: Construction, selected: true },
  { label: 'Garbage', icon: Trash2 },
  { label: 'Streetlight', icon: Lightbulb },
  { label: 'Water leak', icon: Droplets },
  { label: 'Drainage', icon: Waves },
];

export function PhoneMockup() {
  return (
    <div className="relative h-[620px] w-[300px]" aria-hidden>
      {/* Side buttons */}
      <span className="bg-ink-600 absolute top-[118px] -left-[3px] h-8 w-[3px] rounded-l" />
      <span className="bg-ink-600 absolute top-[168px] -left-[3px] h-14 w-[3px] rounded-l" />
      <span className="bg-ink-600 absolute top-[150px] -right-[3px] h-20 w-[3px] rounded-r" />

      {/* Frame: titanium-like edge with a soft top highlight */}
      <div className="absolute inset-0 rounded-[3.2rem] bg-linear-to-b from-[#2a3550] via-[#121a2c] to-[#0b1120] p-[3px] shadow-[0_50px_100px_-30px_rgb(0_0_0/0.9),0_0_0_1px_rgb(255_255_255/0.06)]">
        <div className="h-full w-full rounded-[3.05rem] bg-[#05070c] p-[9px]">
          {/* Screen */}
          <div className="relative h-full w-full overflow-hidden rounded-[2.55rem] bg-[#f6f7fa] text-slate-900">
            <StatusBar />
            {/* Dynamic island */}
            <span className="absolute top-2.5 left-1/2 h-[26px] w-[92px] -translate-x-1/2 rounded-full bg-black" />

            <div className="px-4 pt-2">
              {/* App bar */}
              <div className="flex items-center justify-between">
                <span className="grid size-8 place-items-center rounded-full bg-white shadow-xs ring-1 ring-slate-200/80">
                  <ChevronLeft className="size-4 text-slate-600" />
                </span>
                <div className="flex items-center gap-1.5">
                  <LogoMark className="size-5" />
                  <span className="text-brand-950 text-[13px] font-semibold tracking-tight">
                    New report
                  </span>
                </div>
                <span className="rounded-full bg-teal-50 px-2 py-1 text-[10px] font-semibold text-teal-700 ring-1 ring-teal-200">
                  2 / 3
                </span>
              </div>

              {/* Progress */}
              <div className="mt-3 flex gap-1">
                <span className="h-1 flex-1 rounded-full bg-teal-500" />
                <span className="h-1 flex-1 rounded-full bg-teal-500" />
                <span className="h-1 flex-1 rounded-full bg-slate-200" />
              </div>

              <h3 className="text-brand-950 mt-4 text-[19px] leading-tight font-semibold tracking-[-0.02em]">
                What needs fixing?
              </h3>

              {/* Category chips */}
              <div className="mt-3 flex flex-wrap gap-1.5">
                {categories.map(({ label, icon: Icon, selected }) => (
                  <span
                    key={label}
                    className={cn(
                      'inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-[11px] font-medium',
                      selected
                        ? 'bg-brand-950 text-white shadow-[0_4px_12px_-4px_rgb(11_21_48/0.6)]'
                        : 'bg-white text-slate-600 ring-1 ring-slate-200',
                    )}
                  >
                    <Icon className={cn('size-3', selected ? 'text-teal-300' : 'text-slate-400')} />
                    {label}
                  </span>
                ))}
              </div>

              {/* Photo */}
              <div className="shadow-card mt-3.5 overflow-hidden rounded-2xl bg-white ring-1 ring-slate-200/70">
                <div className="relative h-[118px]">
                  <RoadPhoto />
                  <span className="absolute top-2 left-2 inline-flex items-center gap-1 rounded-full bg-black/45 px-2 py-0.5 text-[10px] font-medium text-white backdrop-blur-sm">
                    <Camera className="size-3" /> Photo attached
                  </span>
                </div>
                <div className="flex items-center justify-between px-3 py-2">
                  <span className="font-mono text-[10px] text-slate-500">
                    IMG_2041.jpg · 1.8 MB
                  </span>
                  <span className="grid size-4 place-items-center rounded-full bg-emerald-500">
                    <Check className="size-2.5 text-white" strokeWidth={3} />
                  </span>
                </div>
              </div>

              {/* Location */}
              <div className="shadow-card mt-3 flex items-start gap-2.5 rounded-2xl bg-white p-3 ring-1 ring-slate-200/70">
                <span className="relative mt-0.5 grid size-7 shrink-0 place-items-center rounded-full bg-teal-50 ring-1 ring-teal-200">
                  <MapPin className="size-3.5 text-teal-600" />
                </span>
                <div className="min-w-0">
                  <p className="text-[10px] font-medium tracking-wide text-slate-400 uppercase">
                    Location
                  </p>
                  <p className="truncate text-[12px] font-medium text-slate-800">
                    MG Road, near Bus Stop 14
                  </p>
                  <p className="text-[11px] text-slate-500">Sector 4, Bhubaneswar</p>
                </div>
              </div>

              {/* Description with typing caret */}
              <div className="shadow-card mt-3 rounded-2xl bg-white p-3 ring-1 ring-teal-400/70">
                <p className="text-[10px] font-medium tracking-wide text-slate-400 uppercase">
                  Description
                </p>
                <p className="mt-1 text-[12px] leading-snug text-slate-700">
                  Deep pothole in the left lane, filling with water after rain
                  <span className="animate-caret ml-px inline-block h-3.5 w-px translate-y-0.5 bg-teal-600" />
                </p>
              </div>

              {/* Submit */}
              <div className="bg-brand-950 mt-3.5 flex h-11 items-center justify-center gap-2 rounded-2xl text-[13px] font-semibold text-white shadow-[0_10px_24px_-10px_rgb(11_21_48/0.8)]">
                Submit report <ArrowRight className="size-4 text-teal-300" />
              </div>
            </div>

            {/* Home indicator */}
            <span className="absolute bottom-2 left-1/2 h-1 w-28 -translate-x-1/2 rounded-full bg-slate-900/80" />
          </div>
        </div>
      </div>

      {/* Glass reflection across the screen */}
      <div className="pointer-events-none absolute inset-[12px] rounded-[2.55rem] bg-linear-to-br from-white/[0.07] via-transparent to-transparent" />
    </div>
  );
}

function StatusBar() {
  return (
    <div className="flex h-11 items-end justify-between px-7 pb-1 text-[12px] font-semibold text-slate-900">
      <span>9:41</span>
      <span className="flex items-center gap-1">
        <SignalHigh className="size-3.5" strokeWidth={2.5} />
        <Wifi className="size-3.5" strokeWidth={2.5} />
        <BatteryFull className="size-4" strokeWidth={2} />
      </span>
    </div>
  );
}

/** Stylised photo of a road with a water-filled pothole (pure SVG). */
function RoadPhoto() {
  return (
    <svg viewBox="0 0 260 118" className="h-full w-full" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id="road-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#a5c4dc" />
          <stop offset="1" stopColor="#dfe8ee" />
        </linearGradient>
        <linearGradient id="road-asphalt" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#4b5563" />
          <stop offset="1" stopColor="#1f2937" />
        </linearGradient>
        <radialGradient id="road-hole" cx="0.5" cy="0.45" r="0.6">
          <stop offset="0" stopColor="#7aa7c4" />
          <stop offset="0.55" stopColor="#3b556b" />
          <stop offset="1" stopColor="#111827" />
        </radialGradient>
      </defs>
      <rect width="260" height="46" fill="url(#road-sky)" />
      {/* Distant buildings and trees */}
      <path d="M0 46V30h18v-8h14v8h10V18h16v28Z" fill="#94a3b8" opacity="0.7" />
      <path d="M196 46V24h14v-6h18v10h12v-8h20v26Z" fill="#94a3b8" opacity="0.7" />
      <circle cx="80" cy="36" r="10" fill="#6b8f71" />
      <circle cx="94" cy="38" r="8" fill="#5c7f62" />
      <circle cx="176" cy="37" r="9" fill="#6b8f71" />
      {/* Road in perspective */}
      <path d="M96 46h68l96 72H0Z" fill="url(#road-asphalt)" />
      <path d="M0 118 96 46H86L0 104Z" fill="#9ca3af" opacity="0.5" />
      <path d="m260 118-96-72h10l86 58Z" fill="#9ca3af" opacity="0.5" />
      {/* Lane markings */}
      <path
        d="M129 50h2l1 8h-4Z M128 64h4l1 12h-6Z M126 84h8l2 18h-12Z"
        fill="#f8fafc"
        opacity="0.85"
      />
      {/* Pothole with water and a sky reflection */}
      <ellipse cx="88" cy="94" rx="40" ry="13" fill="#0f172a" opacity="0.5" />
      <ellipse cx="88" cy="92" rx="36" ry="11" fill="url(#road-hole)" />
      <path
        d="M66 90c10-4 26-5 40-2"
        stroke="#e0f2fe"
        strokeWidth="1.5"
        opacity="0.55"
        fill="none"
      />
      <path
        d="M56 96c-6 1-10 3-12 5M120 96c6 1 9 3 11 5"
        stroke="#111827"
        strokeWidth="1.2"
        opacity="0.7"
      />
    </svg>
  );
}
