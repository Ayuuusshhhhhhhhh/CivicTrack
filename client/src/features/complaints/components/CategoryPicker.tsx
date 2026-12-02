import { Check } from 'lucide-react';
import { useId, type Ref } from 'react';
import { cn } from '@/lib/cn';
import { CATEGORY_LABELS, COMPLAINT_CATEGORIES, type ComplaintCategory } from '@/types/complaint';
import { CATEGORY_META } from '../categoryMeta';

interface CategoryPickerProps {
  value: ComplaintCategory | '';
  onChange: (value: ComplaintCategory) => void;
  error?: string;
  disabled?: boolean;
  /** Receives the first radio, so the form can focus it on a validation error. */
  firstInputRef?: Ref<HTMLInputElement>;
}

/**
 * Category choice as cards. Each card is a native radio input, so the
 * group gets arrow-key navigation, a single tab stop and correct
 * screen-reader semantics from the browser, with no custom keyboard code.
 */
export function CategoryPicker({
  value,
  onChange,
  error,
  disabled,
  firstInputRef,
}: CategoryPickerProps) {
  const name = useId();
  const errorId = `${name}-error`;
  return (
    <fieldset aria-describedby={error ? errorId : undefined} disabled={disabled}>
      <legend className="text-[13px] font-medium text-slate-800">Category</legend>
      <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
        {COMPLAINT_CATEGORIES.map((category, i) => {
          const meta = CATEGORY_META[category];
          const Icon = meta.icon;
          const selected = value === category;
          return (
            <label
              key={category}
              className={cn(
                'group bg-surface relative flex cursor-pointer flex-col gap-2.5 rounded-xl p-3 ring-1 transition-[box-shadow,background-color] duration-200 ring-inset',
                'has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-indigo-500',
                selected
                  ? 'bg-indigo-50/50 shadow-[0_0_0_3px_rgb(99_102_241/0.12)] ring-indigo-500'
                  : error
                    ? 'ring-rose-300 hover:ring-rose-400'
                    : 'ring-slate-200 hover:shadow-xs hover:ring-slate-300',
              )}
            >
              <input
                ref={i === 0 ? firstInputRef : undefined}
                type="radio"
                name={name}
                value={category}
                checked={selected}
                onChange={() => onChange(category)}
                aria-invalid={error ? true : undefined}
                className="sr-only"
              />
              <span className="flex items-start justify-between">
                <span
                  aria-hidden
                  className={cn(
                    'grid size-8 place-items-center rounded-lg ring-1 transition-transform duration-300 ring-inset group-hover:scale-105',
                    meta.tint,
                  )}
                >
                  <Icon className="size-4" />
                </span>
                <span
                  aria-hidden
                  className={cn(
                    'grid size-4.5 place-items-center rounded-full transition-all duration-200',
                    selected ? 'scale-100 bg-indigo-600 text-white' : 'scale-75 opacity-0',
                  )}
                >
                  <Check className="size-3" strokeWidth={3} />
                </span>
              </span>
              <span>
                <span className="block text-[13.5px] font-medium text-slate-900">
                  {CATEGORY_LABELS[category]}
                </span>
                <span className="mt-0.5 block text-[11.5px] leading-snug text-slate-500">
                  {meta.hint}
                </span>
              </span>
            </label>
          );
        })}
      </div>
      {error ? (
        <p id={errorId} role="alert" className="mt-2 text-xs text-rose-600">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}
