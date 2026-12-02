import { X } from 'lucide-react';
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { cn } from '@/lib/cn';

/**
 * Accessible modal on top of the native <dialog> element.
 * showModal() gives us, from the browser itself:
 *  - focus moved into the dialog and trapped there (inert background)
 *  - Escape to close (we listen to the "cancel" event)
 *  - correct stacking above everything (top layer)
 * Focus returns to whatever opened it when it closes.
 */
interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  /** Visually hide the title (still announced to screen readers). */
  hideTitle?: boolean;
  description?: ReactNode;
  children?: ReactNode;
  className?: string;
  variant?: 'panel' | 'media';
}

export function Dialog({
  open,
  onClose,
  title,
  hideTitle,
  description,
  children,
  className,
  variant = 'panel',
}: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      const opener = document.activeElement as HTMLElement | null;
      dialog.showModal();
      return () => opener?.focus?.();
    }
    if (!open && dialog.open) dialog.close();
  }, [open]);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const onCancel = (event: Event) => {
      event.preventDefault(); // we control `open` ourselves
      onClose();
    };
    dialog.addEventListener('cancel', onCancel);
    return () => dialog.removeEventListener('cancel', onCancel);
  }, [onClose]);

  if (!open) return null;

  return createPortal(
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      // Clicking the backdrop (the dialog element itself, outside the panel) closes it.
      onClick={(event) => event.target === event.currentTarget && onClose()}
      className={cn(
        'm-auto max-h-[92dvh] overflow-visible bg-transparent p-0 backdrop:bg-slate-950/55 backdrop:backdrop-blur-[2px]',
        variant === 'panel' ? 'w-[min(92vw,28rem)]' : 'w-[min(94vw,72rem)]',
      )}
    >
      <div
        className={cn(
          'animate-scale-in relative',
          variant === 'panel' && 'bg-surface shadow-overlay rounded-2xl p-6 ring-1 ring-slate-200',
          className,
        )}
      >
        <div className={cn('flex items-start justify-between gap-4', hideTitle && 'sr-only')}>
          <h2 id={titleId} className="text-base font-semibold text-slate-900">
            {title}
          </h2>
        </div>
        {description ? (
          <div id={descriptionId} className="mt-2 text-sm leading-relaxed text-slate-600">
            {description}
          </div>
        ) : null}
        {children}
        {variant === 'media' ? (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="shadow-elevated absolute -top-3 -right-3 grid size-10 place-items-center rounded-full bg-white text-slate-700 ring-1 ring-slate-200 transition-colors hover:bg-slate-50 sm:-top-4 sm:-right-4"
          >
            <X className="size-5" aria-hidden />
          </button>
        ) : null}
      </div>
    </dialog>,
    document.body,
  );
}
