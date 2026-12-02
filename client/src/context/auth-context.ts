import { createContext, useContext } from 'react';
import type { LoginPayload, RegisterPayload, Role, User } from '@/types/auth';

/**
 * Auth state machine:
 *   loading        a token exists and GET /auth/me is in flight
 *   authenticated  the server confirmed the user (role comes from /me)
 *   anonymous      no token, or the server rejected it
 *   unreachable    a token exists but /auth/me failed without an answer
 *                  about the token (network down, timeout, 5xx). The
 *                  token is kept and the user can retry; we don't log
 *                  them out because the server never said it was invalid.
 */
export type AuthStatus = 'loading' | 'authenticated' | 'anonymous' | 'unreachable';

export interface AuthContextValue {
  status: AuthStatus;
  user: User | null;
  /**
   * Why the last session ended: 'logout' (the user chose to) or 'expired'
   * (the API rejected the token). Route guards only remember a "return to"
   * page for expiry, so after a deliberate logout the next person to sign
   * in starts at their own home page.
   */
  endedBy: 'logout' | 'expired' | null;
  login: (payload: LoginPayload) => Promise<User>;
  register: (payload: RegisterPayload) => Promise<User>;
  logout: () => void;
  /** Retry restoring the session after an unreachable result. */
  retrySession: () => void;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}

/** Where each role lands after signing in. */
export const HOME_BY_ROLE: Record<Role, string> = {
  citizen: '/dashboard',
  admin: '/admin',
};

/** Is `path` a page this role may open? Used to honour "return to" redirects. */
export function canAccessPath(role: Role, path: string): boolean {
  if (path === '/admin' || path.startsWith('/admin/')) return role === 'admin';
  if (path === '/dashboard' || path.startsWith('/dashboard/')) return role === 'citizen';
  return true;
}

/**
 * Only same-app paths: "/dashboard/x" yes; "//evil.example" and "/\evil"
 * (which browsers treat as another host) no. The value comes from router
 * state the app sets itself, so this is defence in depth.
 */
export function isSafeReturnPath(value: unknown): value is string {
  return typeof value === 'string' && /^\/(?![/\\])/.test(value);
}
