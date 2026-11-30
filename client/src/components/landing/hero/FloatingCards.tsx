import { Building2, Check, CheckCircle2, Lightbulb } from 'lucide-react';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { cn } from '@/lib/cn';

/**
 * Glass cards that float around the phone. Each shows a real part of the
 * product (complaint ID, status tracking, resolution). All sample content.
 *
 * Two layers per card: the outer element plays the one-time entrance, the
 * inner one the slow float loop, so the two transforms don't fight.
 */
// Nearly opaque: these sit over the phone's bright screen, and see-through
// glass there reads as the card being *behind* the phone.
const cardBase =
  'rounded-2xl border border-white/10 bg-ink-850/[0.97] p-3.5 text-left backdrop-blur-xl ' +
  'shadow-[inset_0_1px_0_rgb(255_255_255/0.06),0_24px_48px_-12px_rgb(0_0_0/0.85),0_0_0_1px_rgb(0_0_0/0.4)]';

export function SubmittedCard({ className }: { className?: string }) {
  return (
    <div className={cn('animate-float-slow', className)}>
      <div className={cn(cardBase, 'w-[218px]')}>
        <div className="flex items-center gap-2.5">
          <span className="grid size-8 place-items-center rounded-full bg-teal-400/15 ring-1 ring-teal-300/30">
            <Check className="size-4 text-teal-300" strokeWidth={2.5} />
          </span>
          <div>
            <p className="text-[13px] font-medium text-white">Report submitted</p>
            <p className="text-[11px] text-slate-400">Just now · Pothole</p>
          </div>
        </div>
        <div className="mt-3 flex items-center justify-between gap-2 rounded-lg bg-black/30 px-2.5 py-1.5 whitespace-nowrap ring-1 ring-white/5">
          <span className="text-[9.5px] tracking-wider text-slate-500 uppercase">ID</span>
          <span className="font-mono text-[12px] font-medium text-teal-200">CIV-2026-000148</span>
        </div>
      </div>
    </div>
  );
}

const steps = [
  { label: 'Submitted', state: 'done' },
  { label: 'In progress', state: 'current' },
  { label: 'Resolved', state: 'todo' },
] as const;

export function StatusCard({ className }: { className?: string }) {
  return (
    <div className={cn('animate-float-slower [animation-delay:-3s]', className)}>
      <div className={cn(cardBase, 'w-[236px]')}>
        <div className="flex items-center justify-between">
          <span className="font-mono text-[11px] text-slate-400">CIV-2026-000148</span>
          <StatusBadge status="in_progress" tone="dark" />
        </div>
        <div className="mt-3 flex items-center gap-2 text-[12px] text-slate-300">
          <Building2 className="size-3.5 text-indigo-300" />
          Roads and Infrastructure
        </div>
        <ol className="mt-3.5 flex items-center">
          {steps.map((step, i) => (
            <li key={step.label} className="flex flex-1 items-center last:flex-none">
              <span className="flex flex-col items-center gap-1.5">
                <span
                  className={cn(
                    'relative grid size-4 place-items-center rounded-full',
                    step.state === 'done' && 'bg-teal-400',
                    step.state === 'current' && 'bg-indigo-400 ring-4 ring-indigo-400/20',
                    step.state === 'todo' && 'bg-ink-600 ring-1 ring-white/10',
                  )}
                >
                  {step.state === 'done' ? (
                    <Check className="text-ink-950 size-2.5" strokeWidth={3.5} />
                  ) : null}
                  {step.state === 'current' ? (
                    <span className="animate-pulse-ring absolute inset-0 rounded-full bg-indigo-400" />
                  ) : null}
                </span>
                <span className="text-[9.5px] whitespace-nowrap text-slate-400">{step.label}</span>
              </span>
              {i < steps.length - 1 ? (
                <span
                  className={cn(
                    'mx-1 mb-5 h-px flex-1',
                    i === 0 ? 'bg-teal-400/70' : 'bg-linear-to-r from-indigo-400/60 to-white/10',
                  )}
                />
              ) : null}
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

export function ResolvedCard({ className }: { className?: string }) {
  return (
    <div className={cn('animate-float-slow [animation-delay:-4.5s]', className)}>
      <div className={cn(cardBase, 'flex w-[230px] items-center gap-3')}>
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-emerald-400/12 ring-1 ring-emerald-300/25">
          <Lightbulb className="size-4 text-emerald-300" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[12.5px] font-medium text-white">Streetlight restored</p>
          <p className="font-mono text-[10.5px] text-slate-500">CIV-2026-000131</p>
        </div>
        <CheckCircle2 className="size-4.5 shrink-0 text-emerald-300" />
      </div>
    </div>
  );
}
