import { About } from '@/components/landing/About';
import { Features } from '@/components/landing/Features';
import { FinalCta } from '@/components/landing/FinalCta';
import { Footer } from '@/components/landing/Footer';
import { Hero } from '@/components/landing/hero/Hero';
import { HowItWorks } from '@/components/landing/HowItWorks';
import { Navbar } from '@/components/landing/Navbar';
import { ProblemSection } from '@/components/landing/ProblemSection';
import { ProductPreview } from '@/components/landing/ProductPreview';
import { SkipLink } from '@/components/layout/SkipLink';
import { useDocumentMeta } from '@/hooks/useDocumentMeta';

/** Thin glowing rule between sections: a visual seam instead of a hard edge. */
function SectionDivider() {
  return (
    <div
      aria-hidden
      className="mx-auto h-px max-w-5xl bg-linear-to-r from-transparent via-white/10 to-transparent"
    />
  );
}

export default function LandingPage() {
  useDocumentMeta('CivicTrack – Smart Civic Issue Reporting', 'dark');

  return (
    <div className="bg-ink-950 min-h-dvh text-slate-200 selection:bg-teal-300/30 selection:text-white">
      <SkipLink />
      <Navbar />
      <main id="main">
        <Hero />
        <ProblemSection />
        <SectionDivider />
        <HowItWorks />
        <SectionDivider />
        <Features />
        <ProductPreview />
        <SectionDivider />
        <About />
        <FinalCta />
      </main>
      <Footer />
    </div>
  );
}
