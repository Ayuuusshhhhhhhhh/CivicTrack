import { Link } from 'react-router';
import { Container } from '@/components/ui/Container';
import { Logo } from '@/components/ui/Logo';
import { NAV_LINKS } from './navLinks';

const accountLinks = [
  { to: '/login', label: 'Log in' },
  { to: '/register', label: 'Create an account' },
];

export function Footer() {
  return (
    <footer className="relative border-t border-white/[0.06]">
      <Container className="grid gap-12 py-14 sm:grid-cols-[1.6fr_1fr_1fr] sm:py-16">
        <div className="max-w-sm">
          <Logo />
          <p className="mt-4 text-sm leading-relaxed text-slate-400">
            A smart civic issue reporting and management platform connecting citizens with the
            municipal teams that fix their streets.
          </p>
        </div>

        <nav aria-label="Footer">
          <p className="text-xs font-semibold tracking-[0.16em] text-slate-500 uppercase">
            Platform
          </p>
          <ul className="mt-4 space-y-2.5 text-sm">
            {NAV_LINKS.map((link) => (
              <li key={link.href}>
                <a href={link.href} className="text-slate-300 transition-colors hover:text-white">
                  {link.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <div>
          <p className="text-xs font-semibold tracking-[0.16em] text-slate-500 uppercase">
            Account
          </p>
          <ul className="mt-4 space-y-2.5 text-sm">
            {accountLinks.map((link) => (
              <li key={link.to}>
                <Link to={link.to} className="text-slate-300 transition-colors hover:text-white">
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </Container>

      <div className="border-t border-white/[0.06]">
        <Container className="flex flex-col items-center justify-between gap-2 py-6 text-xs text-slate-500 sm:flex-row">
          <p>© {new Date().getFullYear()} CivicTrack. All rights reserved.</p>
          <p>Smart Civic Issue Reporting &amp; Management Platform</p>
        </Container>
      </div>
    </footer>
  );
}
