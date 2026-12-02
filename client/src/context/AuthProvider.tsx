import { AxiosError } from 'axios';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { fetchCurrentUser, loginRequest, registerRequest } from '@/features/auth/authApi';
import { clearToken, getToken, setToken, UNAUTHORIZED_EVENT } from '@/lib/authToken';
import type { LoginPayload, RegisterPayload, User } from '@/types/auth';
import { AuthContext, type AuthContextValue, type AuthStatus } from './auth-context';
import { useToast } from './toast-context';

interface AuthState {
  status: AuthStatus;
  user: User | null;
  endedBy: AuthContextValue['endedBy'];
}

/**
 * Owns the signed-in user for the whole app.
 *
 * - Startup: if a token is stored, it is only a claim. GET /auth/me asks the
 *   server who it belongs to. The role used by route guards comes from that
 *   response, never from decoding the token in the browser.
 * - Login/register: the API returns { user, token }; we store the token
 *   (lib/authToken) and keep the user in state.
 * - Expiry: lib/api.ts clears the token and fires UNAUTHORIZED_EVENT on a
 *   401; we drop the user, and route guards send them to /login.
 *
 * The server still enforces every permission. This state only decides what
 * the UI shows.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const toast = useToast();
  const [state, setState] = useState<AuthState>(() =>
    getToken()
      ? { status: 'loading', user: null, endedBy: null }
      : { status: 'anonymous', user: null, endedBy: null },
  );

  // Restore the session once on startup.
  useEffect(() => {
    if (state.status !== 'loading') return;
    let cancelled = false;

    fetchCurrentUser()
      .then((user) => {
        if (!cancelled) setState({ status: 'authenticated', user, endedBy: null });
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        // 401: the token is invalid (the interceptor already cleared it).
        if (error instanceof AxiosError && error.response?.status === 401) {
          clearToken();
          setState({ status: 'anonymous', user: null, endedBy: 'expired' });
          return;
        }
        // No verdict on the token (offline, timeout, server or database
        // down): keep it and offer a retry instead of signing the user out.
        setState({ status: 'unreachable', user: null, endedBy: null });
      });

    return () => {
      cancelled = true;
    };
  }, [state.status]);

  // The API told us the session is no longer valid (expired, invalid, or
  // the account was deleted). Route guards then redirect to /login.
  useEffect(() => {
    const onUnauthorized = (event: Event) => {
      const code = (event as CustomEvent<{ code?: string }>).detail?.code;
      setState({ status: 'anonymous', user: null, endedBy: 'expired' });
      toast.show({
        tone: 'info',
        title: code === 'TOKEN_EXPIRED' ? 'Your session has expired' : 'You have been signed out',
        description: 'Please log in again to continue.',
      });
    };
    window.addEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
  }, [toast]);

  const login = useCallback(async (payload: LoginPayload) => {
    const { user, token } = await loginRequest(payload);
    setToken(token);
    setState({ status: 'authenticated', user, endedBy: null });
    return user;
  }, []);

  const register = useCallback(async (payload: RegisterPayload) => {
    const { user, token } = await registerRequest(payload);
    setToken(token);
    setState({ status: 'authenticated', user, endedBy: null });
    return user;
  }, []);

  const logout = useCallback(() => {
    clearToken();
    setState({ status: 'anonymous', user: null, endedBy: 'logout' });
  }, []);

  const retrySession = useCallback(() => {
    setState((s) =>
      s.status === 'unreachable' && getToken()
        ? { status: 'loading', user: null, endedBy: null }
        : s,
    );
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({ ...state, login, register, logout, retrySession }),
    [state, login, register, logout, retrySession],
  );

  return <AuthContext value={value}>{children}</AuthContext>;
}
