import axios, { AxiosError } from 'axios';
import { clearToken, getToken, UNAUTHORIZED_EVENT } from './authToken';
import { announceWaking, createWaker } from './serverWake';

/** Single Axios instance for the whole app. */
export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL ?? '/api',
  timeout: 15_000,
});

/**
 * Cold starts (see lib/serverWake.ts). The probe uses plain axios, without
 * this instance's interceptors, and counts any JSON answer from our health
 * endpoint as "awake". In development the API is local, so it gives up fast.
 */
export const serverWaker = createWaker({
  probe: async () => {
    const res = await axios.get(`${api.defaults.baseURL}/health`, {
      timeout: 20_000,
      validateStatus: () => true,
    });
    return typeof res.data === 'object' && res.data !== null && 'success' in res.data;
  },
  maxWaitMs: import.meta.env.PROD ? 100_000 : 5_000,
});

/** Start waking the API without waiting (called once at startup). */
export function warmUpServer() {
  void serverWaker.whenAwake();
}

/** Hold requests until the API is up, then attach the JWT, if there is one. */
api.interceptors.request.use(async (config) => {
  if (!serverWaker.settled) {
    // Only mention it if the wait is noticeable.
    const notice = setTimeout(() => announceWaking(true), 2_500);
    try {
      await serverWaker.whenAwake();
    } finally {
      clearTimeout(notice);
      announceWaking(false);
    }
  }
  const token = getToken();
  if (token) config.headers.set('Authorization', `Bearer ${token}`);
  return config;
});

api.interceptors.response.use((response) => {
  serverWaker.markAwake();
  return response;
});

/**
 * A 401 on a request that carried a token means the session is no longer
 * valid. Clear it and tell the app. A 401 without a token (e.g. a wrong
 * password on the login form) is a normal error for the caller to handle.
 */
api.interceptors.response.use(undefined, (error: unknown) => {
  if (
    error instanceof AxiosError &&
    error.response?.status === 401 &&
    error.config?.headers?.has('Authorization')
  ) {
    clearToken();
    const code = (error.response.data as ApiFailure | undefined)?.error?.code;
    window.dispatchEvent(new CustomEvent(UNAUTHORIZED_EVENT, { detail: { code } }));
  }
  return Promise.reject(error);
});

/** Shapes returned by the backend (see server/src/utils/apiResponse.ts). */
export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface ApiSuccess<T> {
  success: true;
  data: T;
  message?: string;
  meta?: PaginationMeta;
}

export interface ApiFieldError {
  field: string;
  message: string;
}

export interface ApiFailure {
  success: false;
  error: { code: string; message: string; details?: unknown };
}

/** Turn any thrown value into a message that is safe to show in the UI. */
export function getErrorMessage(error: unknown): string {
  if (error instanceof AxiosError) {
    const body = error.response?.data as ApiFailure | undefined;
    if (body?.error?.message) return body.error.message;
    if (error.code === 'ECONNABORTED') return 'The request timed out. Please try again.';
    if (!error.response) return 'Unable to reach the server. Check your connection.';
  }
  return 'Something went wrong. Please try again.';
}

/**
 * Per-field messages from a 422 validation error, keyed by field name, so
 * forms can show each message under the right input.
 * e.g. { email: 'Enter a valid email address' }
 */
export function getFieldErrors(error: unknown): Record<string, string> {
  if (!(error instanceof AxiosError)) return {};
  const body = error.response?.data as ApiFailure | undefined;
  if (body?.error?.code !== 'VALIDATION_ERROR' || !Array.isArray(body.error.details)) return {};

  const result: Record<string, string> = {};
  for (const item of body.error.details as ApiFieldError[]) {
    // Server prefixes the location ("body.email"); forms only need "email".
    const field = item.field.replace(/^(body|query|params)\./, '');
    result[field] ??= item.message;
  }
  return result;
}
