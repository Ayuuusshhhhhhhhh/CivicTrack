import type { Request, RequestHandler } from 'express';
import { isValidObjectId } from 'mongoose';
import type { Role } from '../constants/roles.js';
import { User } from '../models/User.js';
import type { AuthUser } from '../types/express.js';
import { ApiError } from '../utils/ApiError.js';
import { verifyAccessToken } from '../utils/jwt.js';

/**
 * authenticate: requires a valid `Authorization: Bearer <jwt>` header.
 *
 * 1. Extract the token (401 MISSING_TOKEN if absent or malformed header).
 * 2. Verify signature, algorithm, issuer, audience and expiry
 *    (401 INVALID_TOKEN / TOKEN_EXPIRED).
 * 3. Load the user from MongoDB (401 USER_NOT_FOUND if deleted).
 *
 * Step 3 costs one indexed query per request. In return the role comes from
 * the database, not the token, so deleting a user or changing a role takes
 * effect immediately instead of when the token expires.
 */
export const authenticate: RequestHandler = async (req, _res, next) => {
  const header = req.headers.authorization;
  const match = header?.match(/^Bearer\s+(\S+)$/i);
  if (!match?.[1]) {
    throw ApiError.unauthorized('Authentication required', 'MISSING_TOKEN');
  }

  const payload = verifyAccessToken(match[1]);
  if (!isValidObjectId(payload.sub)) {
    throw ApiError.unauthorized('Invalid authentication token', 'INVALID_TOKEN');
  }

  const user = await User.findById(payload.sub).select('name email role isDemo').lean();
  if (!user) {
    throw ApiError.unauthorized('This account no longer exists', 'USER_NOT_FOUND');
  }

  req.user = {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    role: user.role,
    isDemo: user.isDemo === true,
  };
  next();
};

/**
 * authorize: role check, used after `authenticate`.
 *   router.get('/stats', authenticate, authorize('admin'), handler)
 * Returns 403 (authenticated but not allowed), not 401.
 */
export function authorize(...allowed: Role[]): RequestHandler {
  return (req, _res, next) => {
    if (!req.user) throw ApiError.unauthorized();
    if (!allowed.includes(req.user.role)) throw ApiError.forbidden();
    next();
  };
}

/**
 * Typed accessor for controllers behind `authenticate`. Avoids `req.user!`
 * and fails loudly if a route forgot the middleware.
 */
export function requireUser(req: Request): AuthUser {
  if (!req.user) throw ApiError.unauthorized();
  return req.user;
}
