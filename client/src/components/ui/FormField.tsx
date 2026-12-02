import { AlertCircle, Eye, EyeOff } from 'lucide-react';
import {
  useId,
  useState,
  type InputHTMLAttributes,
  type ReactNode,
  type Ref,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react';
import { cn } from '@/lib/cn';

/**
 * Labelled form controls in two tones:
 *  - dark:  marketing/auth screens (Phase 4)
 *  - light: the citizen product app (Phase 5)
 *
 * Accessibility wiring:
 * - <label htmlFor> is tied to the control via a generated id.
 * - The hint and error are linked with aria-describedby, so screen readers
 *   read them when the field is focused.
 * - aria-invalid marks the field when there's an error; the error message
 *   itself is announced through role="alert".
 */
export type FieldTone = 'dark' | 'light';

const tones = {
  dark: {
    label: 'text-slate-200',
    optional: 'text-slate-500',
    shell:
      'bg-white/[0.03] ring-white/10 focus-within:bg-white/[0.05] focus-within:shadow-[0_0_0_4px_rgb(45_212_191/0.12)] focus-within:ring-teal-300/60',
    shellError:
      'ring-rose-400/60 focus-within:shadow-[0_0_0_4px_rgb(251_113_133/0.12)] focus-within:ring-rose-400/70',
    icon: 'text-slate-500 group-focus-within/field:text-teal-300',
    input: 'text-white placeholder:text-slate-500',
    hint: 'text-slate-400',
    error: 'text-rose-300',
  },
  light: {
    label: 'text-slate-800',
    optional: 'text-slate-400 font-normal',
    shell:
      'bg-surface ring-slate-300/80 shadow-xs hover:ring-slate-400/70 focus-within:ring-indigo-500 focus-within:shadow-[0_0_0_4px_rgb(99_102_241/0.12)]',
    shellError:
      'ring-rose-400 hover:ring-rose-400 focus-within:ring-rose-500 focus-within:shadow-[0_0_0_4px_rgb(244_63_94/0.12)]',
    icon: 'text-slate-400 group-focus-within/field:text-indigo-500',
    input: 'text-slate-900 placeholder:text-slate-400',
    hint: 'text-slate-500',
    error: 'text-rose-600',
  },
} satisfies Record<FieldTone, Record<string, string>>;

interface FieldFrameProps {
  id: string;
  label: string;
  tone: FieldTone;
  error?: string;
  hint?: ReactNode;
  optional?: boolean;
  /** Right-aligned extra next to the label, e.g. a character counter. */
  aside?: ReactNode;
  children: ReactNode;
}

/** Label + control + hint + error. Shared by every field type. */
function FieldFrame({ id, label, tone, error, hint, optional, aside, children }: FieldFrameProps) {
  const t = tones[tone];
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className={cn('block text-[13px] font-medium', t.label)}>
          {label}
          {optional ? <span className={cn('ml-1.5 text-xs', t.optional)}>Optional</span> : null}
        </label>
        {aside}
      </div>
      {children}
      {/* The hint stays visible alongside an error: for passwords it's the
          live rule checklist, which is most useful right after a failed submit. */}
      {hint ? (
        <div id={`${id}-hint`} className={cn('text-xs', t.hint)}>
          {hint}
        </div>
      ) : null}
      {error ? (
        <p
          id={`${id}-error`}
          role="alert"
          className={cn('flex items-start gap-1.5 text-xs', t.error)}
        >
          <AlertCircle className="mt-px size-3.5 shrink-0" aria-hidden />
          {error}
        </p>
      ) : null}
    </div>
  );
}

function useFieldIds(id: string | undefined, hint: unknown, error: unknown) {
  const autoId = useId();
  const fieldId = id ?? autoId;
  const describedBy =
    [hint ? `${fieldId}-hint` : null, error ? `${fieldId}-error` : null]
      .filter(Boolean)
      .join(' ') || undefined;
  return { fieldId, describedBy };
}

function shellClasses(tone: FieldTone, error?: string) {
  const t = tones[tone];
  return cn(
    'group/field relative flex items-center rounded-xl ring-1 transition-[box-shadow,background-color] duration-200 ring-inset',
    t.shell,
    error && t.shellError,
  );
}

interface CommonProps {
  label: string;
  error?: string;
  hint?: ReactNode;
  tone?: FieldTone;
  optional?: boolean;
  aside?: ReactNode;
}

interface TextFieldProps extends CommonProps, InputHTMLAttributes<HTMLInputElement> {
  icon?: ReactNode;
  trailing?: ReactNode;
  /** React 19 passes ref as a normal prop; no forwardRef needed. */
  ref?: Ref<HTMLInputElement>;
}

export function TextField({
  label,
  error,
  hint,
  icon,
  trailing,
  tone = 'dark',
  optional,
  aside,
  className,
  id,
  ref,
  ...rest
}: TextFieldProps) {
  const { fieldId, describedBy } = useFieldIds(id, hint, error);
  const t = tones[tone];
  return (
    <FieldFrame id={fieldId} {...{ label, tone, error, hint, optional, aside }}>
      <div className={shellClasses(tone, error)}>
        {icon ? (
          <span className={cn('pointer-events-none pl-3.5 transition-colors', t.icon)}>{icon}</span>
        ) : null}
        <input
          ref={ref}
          id={fieldId}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={cn(
            'w-full min-w-0 bg-transparent px-3.5 focus:outline-none',
            tone === 'dark' ? 'h-12 text-[15px]' : 'h-11 text-[14.5px]',
            t.input,
            className,
          )}
          {...rest}
        />
        {trailing}
      </div>
    </FieldFrame>
  );
}

interface TextAreaFieldProps extends CommonProps, TextareaHTMLAttributes<HTMLTextAreaElement> {
  ref?: Ref<HTMLTextAreaElement>;
}

export function TextAreaField({
  label,
  error,
  hint,
  tone = 'light',
  optional,
  aside,
  className,
  id,
  ref,
  ...rest
}: TextAreaFieldProps) {
  const { fieldId, describedBy } = useFieldIds(id, hint, error);
  return (
    <FieldFrame id={fieldId} {...{ label, tone, error, hint, optional, aside }}>
      <div className={shellClasses(tone, error)}>
        <textarea
          ref={ref}
          id={fieldId}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={cn(
            'min-h-32 w-full resize-y bg-transparent px-3.5 py-3 text-[14.5px] leading-relaxed focus:outline-none',
            tones[tone].input,
            className,
          )}
          {...rest}
        />
      </div>
    </FieldFrame>
  );
}

/** Character counter for the `aside` slot: turns amber near the limit, red past it. */
export function CharCount({ value, max }: { value: string; max: number }) {
  const length = value.trim().length;
  return (
    <span
      className={cn(
        'text-xs tabular-nums',
        length > max ? 'text-rose-600' : length > max * 0.9 ? 'text-amber-600' : 'text-slate-400',
      )}
      aria-live="polite"
    >
      {length}/{max}
    </span>
  );
}

/** Password field with a show/hide toggle button. */
export function PasswordField(props: Omit<TextFieldProps, 'type' | 'trailing'>) {
  const [visible, setVisible] = useState(false);
  return (
    <TextField
      type={visible ? 'text' : 'password'}
      trailing={
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? 'Hide password' : 'Show password'}
          aria-pressed={visible}
          className="mr-1.5 grid size-9 shrink-0 place-items-center rounded-lg text-slate-400 transition-colors hover:bg-white/[0.06] hover:text-white"
        >
          {visible ? (
            <EyeOff className="size-4" aria-hidden />
          ) : (
            <Eye className="size-4" aria-hidden />
          )}
        </button>
      }
      {...props}
    />
  );
}

/** Compact native <select> for filter bars (light tone). Native = accessible + mobile pickers. */
export function SelectControl({
  className,
  wrapperClassName,
  children,
  ...rest
}: SelectHTMLAttributes<HTMLSelectElement> & { wrapperClassName?: string }) {
  return (
    <div className={cn('relative', wrapperClassName)}>
      <select
        className={cn(
          'bg-surface h-10 w-full cursor-pointer appearance-none rounded-lg pr-9 pl-3 text-[13.5px] text-slate-700 shadow-xs ring-1 ring-slate-300/80 transition-shadow ring-inset hover:ring-slate-400/70 focus:ring-indigo-500 focus:outline-none',
          className,
        )}
        {...rest}
      >
        {children}
      </select>
      <svg
        aria-hidden
        viewBox="0 0 16 16"
        className="pointer-events-none absolute top-1/2 right-3 size-3.5 -translate-y-1/2 text-slate-400"
      >
        <path
          d="m4 6 4 4 4-4"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
}
