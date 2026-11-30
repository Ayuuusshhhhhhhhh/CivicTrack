import type { HTMLAttributes, PointerEvent } from 'react';
import { cn } from '@/lib/cn';

/**
 * Glass card with a soft teal light that follows the pointer.
 * Pointer position is written to CSS variables (--spot-x/--spot-y) and the
 * `spotlight` utility paints the gradient, so React doesn't re-render on
 * mouse move.
 */
export function SpotlightCard({ className, children, ...rest }: HTMLAttributes<HTMLDivElement>) {
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    event.currentTarget.style.setProperty('--spot-x', `${event.clientX - rect.left}px`);
    event.currentTarget.style.setProperty('--spot-y', `${event.clientY - rect.top}px`);
  };

  return (
    <div
      onPointerMove={onPointerMove}
      className={cn(
        'spotlight glass group/card rounded-3xl transition-[transform,border-color,background-color] duration-500 ease-(--ease-out-soft)',
        'hover:-translate-y-1 hover:border-white/15 hover:bg-white/[0.05]',
        className,
      )}
      {...rest}
    >
      {children}
    </div>
  );
}
