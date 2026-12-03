/**
 * Public demo accounts (recruiters, reviewers). The rules are enforced
 * here on the server; the UI only explains them.
 *
 * - Demo admin: reads only synthetic complaints (`isDemo: true`) and their
 *   statistics and analytics. Real complaints don't exist for it: lists,
 *   counts and analytics exclude them, and opening one returns 404. Every
 *   change (status, department, remarks) returns 403 DEMO_READ_ONLY.
 * - Demo citizen: a shared account. It can file text-only complaints,
 *   which are marked synthetic. Photo uploads return 403, so nobody can use
 *   it to fill the Cloudinary quota, and it has a fixed total cap on top of
 *   the normal hourly limit, so it can't fill the database either.
 * - Synthetic records can't be changed through the API by any demo account,
 *   and citizens have no edit or delete endpoints at all.
 *
 * `isDemo` is set only by the demo seed script. Registration always creates
 * a normal citizen.
 */
import type { RequestHandler } from 'express';
import type { QueryFilter } from 'mongoose';
import type { AuthUser } from '../types/express.js';
import { ApiError } from '../utils/ApiError.js';

/** Most complaints the shared demo citizen account can file itself (seeded ones excluded). */
export const DEMO_CITIZEN_COMPLAINT_CAP = 50;

/** Seeded complaints carry this Idempotency-Key prefix. */
export const DEMO_SEED_KEY_PREFIX = 'demo-seed-v1-';

/** Extra filter for every admin read: demo admins see synthetic data only. */
export function adminScope<T>(user: Pick<AuthUser, 'isDemo'> | undefined): QueryFilter<T> {
  return (user?.isDemo ? { isDemo: true } : {}) as QueryFilter<T>;
}

export function demoReadOnly() {
  return new ApiError(
    403,
    'DEMO_READ_ONLY',
    'This is a read-only demo account. Changes are disabled.',
  );
}

/** Service-level guard (defence in depth behind the route middleware). */
export function assertCanModify(actor: Pick<AuthUser, 'isDemo'>) {
  if (actor.isDemo) throw demoReadOnly();
}

/** Route middleware for admin write endpoints. Runs after `authenticate`. */
export const forbidDemoWrites: RequestHandler = (req, _res, next) => {
  if (req.user?.isDemo) return next(demoReadOnly());
  next();
};

/**
 * Before multipart parsing: a demo account can't send a photo, so the file
 * is never read into memory or uploaded.
 */
export const forbidDemoUploads: RequestHandler = (req, _res, next) => {
  if (req.user?.isDemo && req.is('multipart/form-data')) return next(demoUploadsDisabled());
  next();
};

export function demoUploadsDisabled() {
  return new ApiError(
    403,
    'DEMO_UPLOADS_DISABLED',
    'Photo uploads are turned off for the shared demo account. Remove the photo, or register your own account.',
  );
}

export function demoCapReached() {
  return ApiError.tooManyRequests(
    'The shared demo account has reached its complaint limit. Register your own account to keep trying it out.',
  );
}
