import axios, { AxiosError } from 'axios';

/**
 * Single Axios instance for the whole app.
 * Phase 4/7 add interceptors here for attaching the JWT and handling 401s.
 */
export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL ?? '/api',
  timeout: 15_000,
});

/** Shapes returned by the backend (see server/src/utils/apiResponse.ts). */
export interface ApiSuccess<T> {
  success: true;
  data: T;
  message?: string;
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
