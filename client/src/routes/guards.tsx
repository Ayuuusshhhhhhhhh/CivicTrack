import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router';
import { WifiOff } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { FullPageSpinner } from '@/components/ui/Spinner';
import { canAccessPath, HOME_BY_ROLE, isSafeReturnPath, useAuth } from '@/context/auth-context';
import type { Role } from '@/types/auth';

/**
 * Route guards. They decide what the UI shows; the API enforces the real
 * permissions on every request regardless.
 */

/**
 * Only signed-in users with `role` may see `children`.
 * - Still checking the session: spinner (no flash of the login page).
 * - Signed out: /login, remembering where they were going.
 * - Wrong role: their own home (a citizen opening /admin lands on /dashboard).
 */
export function RequireAuth({ role, children }: { role: Role; children: ReactNode }) {
  const { status, user, endedBy, retrySession, logout } = useAuth();
  const location = useLocation();

  if (status === 'loading') return <FullPageSpinner label="Restoring your session" />;
  if (status === 'unreachable')
    return <SessionUnavailable onRetry={retrySession} onLogout={logout} />;
  if (status === 'anonymous' || !user) {
    // After a deliberate logout, don't carry the previous user's page into
    // the next sign-in; after expiry, return the same user to where they were.
    const state = endedBy === 'logout' ? undefined : { from: location.pathname + location.search };
    return <Navigate to="/login" replace state={state} />;
  }
  if (user.role !== role) return <Navigate to={HOME_BY_ROLE[user.role]} replace />;
  return children;
}

/**
 * Login/register pages. Once the user is authenticated (already signed in,
 * or the form just succeeded) this is the single place that redirects:
 * back to the page they originally asked for if their role may open it,
 * otherwise to their role's home. The forms themselves never navigate, so
 * there's no race between two redirects.
 */
export function GuestOnly({ children }: { children: ReactNode }) {
  const { status, user } = useAuth();
  const location = useLocation();

  if (status === 'loading') return <FullPageSpinner label="Restoring your session" />;
  if (status === 'authenticated' && user) {
    const from = (location.state as { from?: unknown } | null)?.from;
    const target =
      isSafeReturnPath(from) && canAccessPath(user.role, from) ? from : HOME_BY_ROLE[user.role];
    return <Navigate to={target} replace />;
  }
  return children;
}

/** Shown when the session couldn't be checked because the server didn't answer. */
function SessionUnavailable({ onRetry, onLogout }: { onRetry: () => void; onLogout: () => void }) {
  return (
    <main className="bg-ink-950 grid min-h-dvh place-items-center px-6 text-center">
      <div className="max-w-sm" role="alert">
        <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-white/5 text-teal-300 ring-1 ring-white/10">
          <WifiOff className="size-5" aria-hidden />
        </span>
        <h1 className="mt-5 text-xl font-semibold text-white">We can't reach CivicTrack</h1>
        <p className="mt-2 text-[14.5px] leading-relaxed text-slate-300">
          Your session is still saved on this device. Check your connection, then try again.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Button onClick={onRetry}>Try again</Button>
          <Button variant="ghost" onClick={onLogout}>
            Log out
          </Button>
        </div>
      </div>
    </main>
  );
}
