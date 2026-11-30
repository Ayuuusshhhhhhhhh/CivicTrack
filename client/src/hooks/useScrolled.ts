import { useSyncExternalStore } from 'react';

/**
 * True when the page is scrolled past `offset` pixels. Drives the navbar's
 * transparent -> frosted transition.
 *
 * useSyncExternalStore subscribes to the browser's scroll position as an
 * external store, the React 18+ way to read values React doesn't own.
 */
export function useScrolled(offset = 12) {
  return useSyncExternalStore(
    (onChange) => {
      window.addEventListener('scroll', onChange, { passive: true });
      return () => window.removeEventListener('scroll', onChange);
    },
    () => window.scrollY > offset,
    () => false,
  );
}
