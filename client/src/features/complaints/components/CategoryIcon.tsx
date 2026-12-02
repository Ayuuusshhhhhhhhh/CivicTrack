import { cn } from '@/lib/cn';
import type { ComplaintCategory } from '@/types/complaint';
import { CATEGORY_META } from '../categoryMeta';

export function CategoryIcon({
  category,
  size = 'md',
  className,
}: {
  category: ComplaintCategory;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}) {
  const { icon: Icon, tint } = CATEGORY_META[category];
  return (
    <span
      aria-hidden
      className={cn(
        'grid shrink-0 place-items-center ring-1 ring-inset',
        tint,
        size === 'sm' && 'size-7 rounded-md',
        size === 'md' && 'size-9 rounded-lg',
        size === 'lg' && 'size-11 rounded-xl',
        className,
      )}
    >
      <Icon className={size === 'lg' ? 'size-5' : size === 'md' ? 'size-[17px]' : 'size-3.5'} />
    </span>
  );
}
