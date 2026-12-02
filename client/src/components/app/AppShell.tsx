import { FileText, LayoutGrid, LogOut, Menu, Plus, X, type LucideIcon } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router';
import { SkipLink } from '@/components/layout/SkipLink';
import { Logo } from '@/components/ui/Logo';
import { useAuth } from '@/context/auth-context';
import { useToast } from '@/context/toast-context';
import { cn } from '@/lib/cn';
import { initials } from '@/lib/format';

/**
 * Citizen application frame.
 *  - lg+: fixed sidebar (brand, navigation, primary action, account).
 *  - below lg: compact top bar with a Report shortcut and a menu button
 *    that opens the same navigation in a drawer.
 * Pages render into <Outlet /> inside a consistent content container.
 */
interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  end?: boolean;
}

const NAV: NavItem[] = [
  { to: '/dashboard', label: 'Overview', icon: LayoutGrid, end: true },
  { to: '/dashboard/complaints', label: 'My complaints', icon: FileText },
];

export function AppShell() {
  return (
    <div className="bg-canvas min-h-dvh">
      <SkipLink />
      <aside className="bg-surface fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-slate-200/80 lg:flex">
        <SidebarContent />
      </aside>
      <MobileTopBar />
      <div className="lg:pl-64">
        <main
          id="main"
          className="mx-auto w-full max-w-6xl px-4 pt-6 pb-16 sm:px-6 lg:px-10 lg:pt-10"
        >
          <Outlet />
        </main>
      </div>
    </div>
  );
}

function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <div className="flex h-full flex-col">
      <div className="flex h-16 items-center px-5">
        <Logo tone="light" />
      </div>

      <div className="px-3 pt-2">
        <Link
          to="/dashboard/report"
          onClick={onNavigate}
          className="group bg-brand-900 hover:bg-brand-800 flex h-10 items-center justify-center gap-2 rounded-lg text-sm font-medium text-white shadow-[0_1px_0_rgb(255_255_255/0.08)_inset,0_6px_16px_-8px_rgb(15_29_61/0.7)] transition-[background-color,transform] duration-200 active:translate-y-px"
        >
          <Plus
            className="size-4 text-teal-300 transition-transform duration-300 group-hover:rotate-90"
            aria-hidden
          />
          Report an issue
        </Link>
      </div>

      <nav aria-label="Citizen" className="mt-6 px-3">
        <p className="px-2.5 pb-2 text-[11px] font-semibold tracking-[0.08em] text-slate-400 uppercase">
          Workspace
        </p>
        <ul className="space-y-0.5">
          {NAV.map((item) => (
            <li key={item.to}>
              <SidebarLink item={item} onNavigate={onNavigate} />
            </li>
          ))}
        </ul>
      </nav>

      <div className="mt-auto p-3">
        <AccountCard />
      </div>
    </div>
  );
}

function SidebarLink({ item, onNavigate }: { item: NavItem; onNavigate?: () => void }) {
  const Icon = item.icon;
  return (
    <NavLink
      to={item.to}
      end={item.end}
      onClick={onNavigate}
      className={({ isActive }) =>
        cn(
          'group relative flex h-9 items-center gap-2.5 rounded-lg px-2.5 text-[13.5px] transition-colors',
          isActive
            ? 'bg-indigo-50/80 font-medium text-indigo-950'
            : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-900',
        )
      }
    >
      {({ isActive }) => (
        <>
          {/* Active marker */}
          <span
            aria-hidden
            className={cn(
              'absolute top-2 bottom-2 -left-3 w-[3px] rounded-r-full bg-indigo-600 transition-opacity',
              isActive ? 'opacity-100' : 'opacity-0',
            )}
          />
          <Icon
            className={cn(
              'size-4 transition-colors',
              isActive ? 'text-indigo-600' : 'text-slate-400 group-hover:text-slate-600',
            )}
            aria-hidden
          />
          {item.label}
        </>
      )}
    </NavLink>
  );
}

function AccountCard() {
  const { user, logout } = useAuth();
  const toast = useToast();
  if (!user) return null;

  return (
    <div className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-2.5">
      <div className="flex items-center gap-2.5">
        <span
          aria-hidden
          className="from-brand-800 to-brand-950 grid size-9 shrink-0 place-items-center rounded-full bg-linear-to-br text-[12px] font-semibold text-white ring-2 ring-white"
        >
          {initials(user.name)}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[13px] font-medium text-slate-900">{user.name}</p>
          <p className="truncate text-[12px] text-slate-500">{user.email}</p>
        </div>
      </div>
      <button
        type="button"
        onClick={() => {
          logout();
          toast.show({ tone: 'info', title: 'You have been logged out' });
        }}
        className="mt-2.5 flex h-8 w-full items-center justify-center gap-1.5 rounded-lg text-[12.5px] font-medium text-slate-600 ring-1 ring-slate-200 transition-colors ring-inset hover:bg-white hover:text-slate-900"
      >
        <LogOut className="size-3.5" aria-hidden />
        Log out
      </button>
    </div>
  );
}

/**
 * Mobile/tablet navigation. The drawer is a native modal <dialog>, so the
 * browser traps focus inside it and Escape closes it. It closes on any
 * route change, and focus returns to the menu button.
 */
function MobileTopBar() {
  const [open, setOpen] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const location = useLocation();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) {
      dialog.close();
      buttonRef.current?.focus();
    }
  }, [open]);

  // Close when the route changes (e.g. after tapping a link in the drawer).
  const [lastPath, setLastPath] = useState(location.pathname);
  if (lastPath !== location.pathname) {
    setLastPath(location.pathname);
    if (open) setOpen(false);
  }

  return (
    <>
      <header className="bg-surface/85 sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-slate-200/80 px-4 backdrop-blur-lg sm:px-6 lg:hidden">
        <Logo tone="light" />
        <div className="flex items-center gap-1.5">
          <Link
            to="/dashboard/report"
            className="bg-brand-900 hover:bg-brand-800 flex h-9 items-center gap-1.5 rounded-lg px-3 text-[13px] font-medium text-white transition-colors"
          >
            <Plus className="size-4 text-teal-300" aria-hidden />
            Report
          </Link>
          <button
            ref={buttonRef}
            type="button"
            onClick={() => setOpen(true)}
            aria-label="Open navigation"
            aria-expanded={open}
            aria-controls="app-drawer"
            data-app-menu-toggle
            className="grid size-10 place-items-center rounded-lg text-slate-600 transition-colors hover:bg-slate-100"
          >
            <Menu className="size-5" aria-hidden />
          </button>
        </div>
      </header>

      <dialog
        id="app-drawer"
        ref={dialogRef}
        aria-label="Navigation"
        onCancel={(event) => {
          event.preventDefault();
          setOpen(false);
        }}
        onClick={(event) => event.target === event.currentTarget && setOpen(false)}
        className="m-0 h-dvh max-h-none w-[min(85vw,18rem)] max-w-none bg-transparent p-0 backdrop:bg-slate-950/40 backdrop:backdrop-blur-[2px] lg:hidden"
      >
        <div className="bg-surface shadow-overlay relative h-full animate-[drawer-in_260ms_var(--ease-out-soft)]">
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Close navigation"
            className="absolute top-3 right-3 z-10 grid size-10 place-items-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="size-5" aria-hidden />
          </button>
          <SidebarContent onNavigate={() => setOpen(false)} />
        </div>
      </dialog>
    </>
  );
}
