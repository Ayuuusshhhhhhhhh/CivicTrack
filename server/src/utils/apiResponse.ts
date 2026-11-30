import type { Response } from 'express';

/**
 * Every API response uses one of two shapes, so the frontend can handle
 * them with a single Axios interceptor:
 *
 *   Success: { success: true,  data: T, message?: string, meta?: {...} }
 *   Failure: { success: false, error: { code, message, details? } }
 */
export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface SuccessBody<T> {
  success: true;
  data: T;
  message?: string;
  meta?: PaginationMeta;
}

export interface ErrorBody {
  success: false;
  error: { code: string; message: string; details?: unknown };
}

export function sendSuccess<T>(
  res: Response,
  data: T,
  options: { status?: number; message?: string; meta?: PaginationMeta } = {},
) {
  const body: SuccessBody<T> = { success: true, data };
  if (options.message) body.message = options.message;
  if (options.meta) body.meta = options.meta;
  return res.status(options.status ?? 200).json(body);
}
