import { api, type ApiSuccess } from '@/lib/api';
import type { AuthResponse, LoginPayload, RegisterPayload, User } from '@/types/auth';

/**
 * Typed wrappers around the /api/auth endpoints. The AuthProvider and the
 * login/register pages (Phase 4) call these. Storing the token is the
 * provider's job, so these functions have no side effects.
 */

export async function registerRequest(payload: RegisterPayload): Promise<AuthResponse> {
  const res = await api.post<ApiSuccess<AuthResponse>>('/auth/register', payload);
  return res.data.data;
}

export async function loginRequest(payload: LoginPayload): Promise<AuthResponse> {
  const res = await api.post<ApiSuccess<AuthResponse>>('/auth/login', payload);
  return res.data.data;
}

export async function fetchCurrentUser(): Promise<User> {
  const res = await api.get<ApiSuccess<{ user: User }>>('/auth/me');
  return res.data.data.user;
}
