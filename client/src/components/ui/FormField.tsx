import { AlertCircle, Eye, EyeOff } from 'lucide-react';
import { useId, useState, type InputHTMLAttributes, type ReactNode, type Ref } from 'react';
import { cn } from '@/lib/cn';

/**
 * Labelled text input for the dark auth screens.
 *
 * Accessibility wiring:
 * - <label htmlFor> is tied to the input via a generated id.
 * - The hint and error are linked with aria-describedby, so screen readers
 *   read them when the field is focused.
 * - aria-invalid marks the field when there's an error; the error message
 *   itself is announced through role="alert".
 */
interface TextFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  error?: string;
  hint?: ReactNode;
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
  className,
  id,
  ref,
  ...rest
}: TextFieldProps) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const hintId = `${inputId}-hint`;
  const errorId = `${inputId}-error`;
  const describedBy = [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(' ');

  return (
    <div className="space-y-1.5">
      <label htmlFor={inputId} className="block text-[13px] font-medium text-slate-200">
        {label}
      </label>
      <div
        className={cn(
          'group/field relative flex items-center rounded-xl bg-white/[0.03] ring-1 ring-white/10 transition-[box-shadow,background-color] duration-200 ring-inset',
          'focus-within:bg-white/[0.05] focus-within:shadow-[0_0_0_4px_rgb(45_212_191/0.12)] focus-within:ring-teal-300/60',
          error &&
            'ring-rose-400/60 focus-within:shadow-[0_0_0_4px_rgb(251_113_133/0.12)] focus-within:ring-rose-400/70',
        )}
      >
        {icon ? (
          <span className="pointer-events-none pl-3.5 text-slate-500 transition-colors group-focus-within/field:text-teal-300">
            {icon}
          </span>
        ) : null}
        <input
          ref={ref}
          id={inputId}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy || undefined}
          className={cn(
            'h-12 w-full min-w-0 bg-transparent px-3.5 text-[15px] text-white placeholder:text-slate-500 focus:outline-none',
            className,
          )}
          {...rest}
        />
        {trailing}
      </div>
      {/* The hint stays visible alongside an error: for passwords it's the
          live rule checklist, which is most useful right after a failed submit. */}
      {hint ? (
        <div id={hintId} className="text-xs text-slate-400">
          {hint}
        </div>
      ) : null}
      {error ? (
        <p id={errorId} role="alert" className="flex items-start gap-1.5 text-xs text-rose-300">
          <AlertCircle className="mt-px size-3.5 shrink-0" aria-hidden />
          {error}
        </p>
      ) : null}
    </div>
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
