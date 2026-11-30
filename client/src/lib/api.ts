import axios, { AxiosError } from 'axios';
import { clearToken, getToken, UNAUTHORIZED_EVENT } from './authToken';

/** Single Axios instance for the whole app. */
export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL ?? '/api',
  timeout: 15_000,
});

/** Attach the JWT, if there is one, to every request. */
api.interceptors.request.use((config) => {
  const token = getToken();
  if (token) config.headers.set('Authorization', `Bearer ${token}`);
  return config;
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
