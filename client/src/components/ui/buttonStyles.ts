import { cn } from '@/lib/cn';

/**
 * One set of button styles shared by <Button> (actions) and <ButtonLink>
 * (navigation). Links stay real <a> elements so middle-click, "open in new
 * tab" and screen-reader semantics work; buttons stay <button>s.
 */
export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'light' | 'outline';
export type ButtonSize = 'sm' | 'md' | 'lg';

const base =
  'group/button relative inline-flex shrink-0 items-center justify-center gap-2 overflow-hidden rounded-full font-medium whitespace-nowrap ' +
  'transition-[background-color,border-color,color,box-shadow,transform] duration-300 ease-(--ease-out-soft) ' +
  'disabled:pointer-events-none disabled:opacity-60 active:translate-y-px';

const variants: Record<ButtonVariant, string> = {
  // Glowing teal: the main call to action on dark backgrounds.
  primary:
    'bg-linear-to-b from-teal-300 to-teal-400 text-ink-950 ' +
    'shadow-[0_0_0_1px_rgb(45_212_191/0.4),0_8px_24px_-6px_rgb(45_212_191/0.55),inset_0_1px_0_rgb(255_255_255/0.45)] ' +
    'hover:-translate-y-0.5 hover:shadow-[0_0_0_1px_rgb(45_212_191/0.6),0_14px_36px_-8px_rgb(45_212_191/0.7),inset_0_1px_0_rgb(255_255_255/0.5)]',
  // Glass button on dark backgrounds.
  secondary:
    'bg-white/[0.04] text-white ring-1 ring-white/12 ring-inset backdrop-blur-md ' +
    'hover:-translate-y-0.5 hover:bg-white/[0.08] hover:ring-white/20',
  ghost: 'text-slate-300 hover:bg-white/[0.06] hover:text-white',
  // Light-theme primary (product app).
  // Disabled: a quiet outlined chip instead of a faded dark block, so a
  // "nothing to save yet" button doesn't look like the main action.
  light:
    'bg-brand-900 text-white shadow-xs hover:bg-brand-800 ' +
    'disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-100 disabled:shadow-none disabled:ring-1 disabled:ring-slate-200 disabled:ring-inset',
  outline:
    'border border-slate-200 bg-surface text-slate-700 shadow-xs hover:bg-slate-50 hover:text-slate-900',
};

const sizes: Record<ButtonSize, string> = {
  sm: 'h-9 px-4 text-sm',
  md: 'h-11 px-5 text-sm',
  lg: 'h-12 px-7 text-[15px]',
};

export function buttonClasses(variant: ButtonVariant = 'primary', size: ButtonSize = 'md') {
  return cn(base, variants[variant], sizes[size]);
}
