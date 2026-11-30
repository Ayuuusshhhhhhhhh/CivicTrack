import { ArrowRight, Menu, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { ButtonLink } from '@/components/ui/Button';
import { buttonClasses } from '@/components/ui/buttonStyles';
import { Container } from '@/components/ui/Container';
import { Logo } from '@/components/ui/Logo';
import { HOME_BY_ROLE, useAuth } from '@/context/auth-context';
import { useScrolled } from '@/hooks/useScrolled';
import { cn } from '@/lib/cn';
import { NAV_LINKS } from './navLinks';

/**
 * Transparent over the hero, frosted once the page scrolls. On small
 * screens the links move into a full-width sheet (MobileMenu).
 */
export function Navbar() {
  const scrolled = useScrolled();
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <header
      className={cn(
        'fixed inset-x-0 top-0 z-50 transition-[background-color,border-color,backdrop-filter] duration-500',
        scrolled || menuOpen
          ? 'bg-ink-950/75 border-b border-white/[0.06] backdrop-blur-xl'
          : 'border-b border-transparent',
      )}
    >
      <Container className="flex h-16 items-center justify-between gap-6 sm:h-[4.5rem]">
        <Logo />

        <nav aria-label="Primary" className="hidden lg:block">
          <ul className="flex items-center gap-1 rounded-full bg-white/[0.03] p-1 ring-1 ring-white/[0.07] ring-inset">
            {NAV_LINKS.map((link) => (
              <li key={link.href}>
                <a
                  href={link.href}
                  className="rounded-full px-4 py-1.5 text-[13.5px] font-medium text-slate-300 transition-colors hover:bg-white/[0.06] hover:text-white"
                >
                  {link.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <div className="hidden items-center gap-2 lg:flex">
          <AccountActions />
        </div>

        <MobileMenuButton open={menuOpen} onToggle={() => setMenuOpen((o) => !o)} />
      </Container>

      <MobileMenu open={menuOpen} onClose={() => setMenuOpen(false)} />
    </header>
  );
}

/** Login / Get Started, or a shortcut to the workspace when signed in. */
function AccountActions({
  stacked = false,
  onNavigate,
}: {
  stacked?: boolean;
  onNavigate?: () => void;
}) {
  const { status, user } = useAuth();
  const size = stacked ? 'lg' : 'sm';

  if (status === 'authenticated' && user) {
    return (
      <ButtonLink
        to={HOME_BY_ROLE[user.role]}
        size={size}
        onClick={onNavigate}
        className={cn(stacked && 'w-full')}
        iconRight={<ArrowRight className="size-4" aria-hidden />}
      >
        {user.role === 'admin' ? 'Open admin workspace' : 'Open my dashboard'}
      </ButtonLink>
    );
  }

  return (
    <>
      <Link
        to="/login"
        onClick={onNavigate}
        className={cn(buttonClasses(stacked ? 'secondary' : 'ghost', size), stacked && 'w-full')}
      >
        Log in
      </Link>
      <ButtonLink
        to="/register"
        size={size}
        onClick={onNavigate}
        className={cn(stacked && 'w-full')}
      >
        Get Started
      </ButtonLink>
    </>
  );
}

function MobileMenuButton({ open, onToggle }: { open: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={open}
      aria-controls="mobile-menu"
      aria-label={open ? 'Close menu' : 'Open menu'}
      data-mobile-menu-toggle
      className="-mr-2 grid size-11 place-items-center rounded-full text-slate-200 transition-colors hover:bg-white/[0.06] lg:hidden"
    >
      {open ? <X className="size-5" aria-hidden /> : <Menu className="size-5" aria-hidden />}
    </button>
  );
}

/**
 * Full-width sheet under the bar. Keyboard behaviour:
 * - opening moves focus to the first link
 * - Escape closes it and returns focus to the menu button
 * - the page behind doesn't scroll while it's open
 */
function MobileMenu({ open, onClose }: { open: boolean; onClose: () => void }) {
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const toggle = document.querySelector<HTMLButtonElement>('[data-mobile-menu-toggle]');
    panelRef.current?.querySelector<HTMLElement>('a, button')?.focus();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
        toggle?.focus();
      }
    };
    // Close if the viewport grows past the mobile breakpoint.
    const desktop = window.matchMedia('(min-width: 1024px)');
    const onResize = () => desktop.matches && onClose();

    document.addEventListener('keydown', onKeyDown);
    desktop.addEventListener('change', onResize);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', onKeyDown);
      desktop.removeEventListener('change', onResize);
    };
  }, [open, onClose]);

  return (
    <div
      id="mobile-menu"
      ref={panelRef}
      hidden={!open}
      className="bg-ink-950/95 h-[calc(100dvh-4rem)] overflow-y-auto border-t border-white/[0.06] backdrop-blur-xl sm:h-[calc(100dvh-4.5rem)] lg:hidden"
    >
      <Container className="flex h-full flex-col pt-6 pb-8">
        <nav aria-label="Mobile">
          <ul className="space-y-1">
            {NAV_LINKS.map((link, i) => (
              <li
                key={link.href}
                className="animate-rise-in"
                style={{ animationDelay: `${i * 50}ms`, animationDuration: '600ms' }}
              >
                <a
                  href={link.href}
                  onClick={(event) => {
                    // The open menu locks page scroll, so the browser's own
                    // anchor jump would do nothing. Close first, then scroll
                    // on the next frame once the lock is released.
                    event.preventDefault();
                    onClose();
                    requestAnimationFrame(() => {
                      document.querySelector(link.href)?.scrollIntoView();
                      history.replaceState(null, '', link.href);
                    });
                  }}
                  className="flex items-center justify-between rounded-2xl px-4 py-4 text-2xl font-semibold tracking-[-0.02em] text-white transition-colors hover:bg-white/[0.04]"
                >
                  {link.label}
                  <ArrowRight className="size-5 text-slate-500" aria-hidden />
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <div className="mt-auto flex flex-col gap-3 pt-8">
          <AccountActions stacked onNavigate={onClose} />
        </div>
      </Container>
    </div>
  );
}
