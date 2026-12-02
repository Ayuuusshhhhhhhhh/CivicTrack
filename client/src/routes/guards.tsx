import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router';
import { FullPageSpinner } from '@/components/ui/Spinner';
import { canAccessPath, HOME_BY_ROLE, useAuth } from '@/context/auth-context';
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
  const { status, user, endedBy } = useAuth();
  const location = useLocation();

  if (status === 'loading') return <FullPageSpinner label="Restoring your session" />;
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
      typeof from === 'string' && from.startsWith('/') && canAccessPath(user.role, from)
        ? from
        : HOME_BY_ROLE[user.role];
    return <Navigate to={target} replace />;
  }
  return children;
}
