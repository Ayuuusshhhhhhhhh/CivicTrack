import type { CSSProperties, ElementType, ReactNode } from 'react';
import { useInView } from '@/hooks/useInView';
import { cn } from '@/lib/cn';

interface RevealProps {
  children: ReactNode;
  /** Stagger offset in ms, e.g. index * 90 for a row of cards. */
  delay?: number;
  as?: ElementType;
  className?: string;
}

/**
 * Fades and lifts its content in the first time it scrolls into view.
 * The animation itself is CSS (the `reveal` utility in styles/index.css);
 * this component only flips data-revealed via IntersectionObserver.
 * With reduced motion the CSS shows the content immediately.
 */
export function Reveal({ children, delay = 0, as: Tag = 'div', className }: RevealProps) {
  const [ref, inView] = useInView<HTMLElement>();
  return (
    <Tag
      ref={ref}
      data-revealed={inView}
      style={{ '--reveal-delay': `${delay}ms` } as CSSProperties}
      className={cn('reveal', className)}
    >
      {children}
    </Tag>
  );
}
