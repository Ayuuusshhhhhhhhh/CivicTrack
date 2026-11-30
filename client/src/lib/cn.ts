import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

/**
 * Merge class names and resolve Tailwind conflicts.
 * cn('px-4 py-2', isLarge && 'px-6') -> 'py-2 px-6'
 * Reusable components use this so callers can override styles safely.
 */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
