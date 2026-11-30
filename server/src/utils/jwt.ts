import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import type { Role } from '../constants/roles.js';
import { ApiError } from './ApiError.js';

/**
 * JWT signing and verification. These settings are pinned on both sides:
 *
 * - algorithm HS256: verify() accepts only this algorithm, which blocks
 *   "alg: none" and algorithm-confusion attacks.
 * - issuer / audience: a token signed for another app that happens to share
 *   the secret is still rejected.
 * - expiresIn: from JWT_EXPIRES_IN. There's no server-side revocation in v1,
 *   so a short lifetime limits the damage if a token leaks.
 */
const ALGORITHM = 'HS256';
const ISSUER = 'civictrack-api';
const AUDIENCE = 'civictrack-client';

export interface AccessTokenPayload {
  /** Subject: the user's MongoDB id. */
  sub: string;
  role: Role;
}

export function signAccessToken(payload: AccessTokenPayload): string {
  return jwt.sign({ role: payload.role }, env.JWT_SECRET, {
    algorithm: ALGORITHM,
    subject: payload.sub,
    issuer: ISSUER,
    audience: AUDIENCE,
    // Validated by the env schema to match the "15m" / "1d" format.
    expiresIn: env.JWT_EXPIRES_IN as jwt.SignOptions['expiresIn'] & string,
  });
}

/**
 * Verify a token and return its payload, or throw a 401 ApiError whose code
 * says why (TOKEN_EXPIRED or INVALID_TOKEN). The client can then say
 * "session expired" instead of a generic error.
 */
export function verifyAccessToken(token: string): AccessTokenPayload {
  try {
    const decoded = jwt.verify(token, env.JWT_SECRET, {
      algorithms: [ALGORITHM],
      issuer: ISSUER,
      audience: AUDIENCE,
    });

    if (typeof decoded === 'string' || typeof decoded.sub !== 'string') {
      throw ApiError.unauthorized('Invalid authentication token', 'INVALID_TOKEN');
    }
    return { sub: decoded.sub, role: decoded.role as Role };
  } catch (err) {
    if (err instanceof ApiError) throw err;
    if (err instanceof jwt.TokenExpiredError) {
      throw ApiError.unauthorized(
        'Your session has expired. Please log in again.',
        'TOKEN_EXPIRED',
      );
    }
    // JsonWebTokenError (bad signature, malformed), NotBeforeError, etc.
    throw ApiError.unauthorized('Invalid authentication token', 'INVALID_TOKEN');
  }
}
