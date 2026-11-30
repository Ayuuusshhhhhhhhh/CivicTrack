import { ArrowLeft, MapPinOff } from 'lucide-react';
import { ButtonLink } from '@/components/ui/Button';
import { useDocumentMeta } from '@/hooks/useDocumentMeta';

export default function NotFoundPage() {
  useDocumentMeta('Page not found · CivicTrack', 'dark');

  return (
    <main
      id="main"
      className="bg-ink-950 relative isolate grid min-h-dvh place-items-center overflow-hidden px-6 text-center"
    >
      <div aria-hidden className="bg-grid absolute inset-0 -z-10 opacity-60" />
      <div
        aria-hidden
        className="absolute top-1/3 left-1/2 -z-10 size-[30rem] -translate-1/2 rounded-full bg-teal-500/[0.12] blur-[100px]"
      />
      <div className="animate-rise-in">
        <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-white/[0.04] ring-1 ring-white/10">
          <MapPinOff className="size-6 text-teal-300" aria-hidden />
        </span>
        <p className="mt-8 font-mono text-sm text-teal-300">404</p>
        <h1 className="mt-2 text-4xl font-semibold tracking-[-0.035em] text-white sm:text-5xl">
          This street isn't on our map.
        </h1>
        <p className="mx-auto mt-4 max-w-md text-slate-400">
          The page you're looking for doesn't exist or has moved.
        </p>
        <ButtonLink
          to="/"
          className="mt-8"
          iconRight={<ArrowLeft className="order-first size-4" aria-hidden />}
        >
          Back to home
        </ButtonLink>
      </div>
    </main>
  );
}
