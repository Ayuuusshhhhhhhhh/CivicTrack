import { useEffect, useRef, useState } from 'react';

/**
 * True once the element has scrolled into view (and stays true).
 * Used for scroll reveals and to start counters only when visible.
 *
 * One-shot on purpose: content that re-animates every time you scroll past
 * it is distracting. Falls back to "visible" where IntersectionObserver is
 * missing, so content is never stuck hidden.
 */
export function useInView<T extends Element>(options?: {
  rootMargin?: string;
  threshold?: number;
}) {
  const ref = useRef<T>(null);
  const [inView, setInView] = useState(
    () => typeof window !== 'undefined' && !('IntersectionObserver' in window),
  );
  const rootMargin = options?.rootMargin ?? '0px 0px -12% 0px';
  const threshold = options?.threshold ?? 0.15;

  useEffect(() => {
    const node = ref.current;
    if (!node || inView) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setInView(true);
          observer.disconnect();
        }
      },
      { rootMargin, threshold },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [inView, rootMargin, threshold]);

  return [ref, inView] as const;
}
