import rateLimit, { ipKeyGenerator } from 'express-rate-limit';
import { ApiError } from '../utils/ApiError.js';

/**
 * Stricter limits for authentication routes, on top of the global /api
 * limiter in app.ts.
 *
 * The counters live in memory. That's fine for one server instance; with
 * several instances, switch to a shared store (e.g. Redis) so they share
 * counts.
 */

/**
 * Login: 10 failed attempts per 15 minutes per IP + email.
 * - Successful logins don't count, so a user who mistypes once isn't punished.
 * - Including the email means one attacker can't lock out other users on a
 *   shared IP (campus or office NAT) just by guessing at one account.
 */
export const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  skipSuccessfulRequests: true,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  keyGenerator: (req) => {
    const ip = ipKeyGenerator(req.ip ?? 'unknown');
    const body = req.body as { email?: unknown } | undefined;
    const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
    return `${ip}:${email}`;
  },
  handler: (_req, _res, next) =>
    next(ApiError.tooManyRequests('Too many login attempts. Please try again in 15 minutes.')),
});

/**
 * Login, per IP across all emails: 100 failed attempts per 15 minutes.
 * The per-email limiter above stops guessing one account's password; this
 * one stops a single IP from trying a few passwords against thousands of
 * accounts (credential stuffing). 100 leaves room for a shared office or
 * campus network where many people mistype at once.
 */
export const loginIpLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 100,
  skipSuccessfulRequests: true,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  keyGenerator: (req) => ipKeyGenerator(req.ip ?? 'unknown'),
  handler: (_req, _res, next) =>
    next(
      ApiError.tooManyRequests(
        'Too many failed login attempts from this network. Please try again in 15 minutes.',
      ),
    ),
});

/** Registration: 10 accounts per hour per IP, to slow down bulk sign-ups. */
export const registerLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  handler: (_req, _res, next) =>
    next(ApiError.tooManyRequests('Too many accounts created from this network. Try again later.')),
});

/**
 * Complaint submission: 20 per hour per citizen account (falls back to IP).
 * Must run after `authenticate` so req.user is set. Rejected submissions
 * (validation errors, failed uploads) don't count against the user.
 */
export const complaintCreateLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 20,
  skipFailedRequests: true,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  keyGenerator: (req) => (req.user ? `user:${req.user.id}` : ipKeyGenerator(req.ip ?? 'unknown')),
  handler: (_req, _res, next) =>
    next(ApiError.tooManyRequests('You have submitted many complaints recently. Try again later.')),
});
