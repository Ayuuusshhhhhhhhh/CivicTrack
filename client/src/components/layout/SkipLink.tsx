/** First focusable element on every page: jumps keyboard users past the navigation. */
export function SkipLink({ target = '#main' }: { target?: string }) {
  return (
    <a
      href={target}
      className="text-ink-950 shadow-elevated fixed top-3 left-3 z-[200] -translate-y-20 rounded-full bg-teal-300 px-4 py-2 text-sm font-semibold transition-transform focus:translate-y-0"
    >
      Skip to content
    </a>
  );
}
