import { Router } from 'express';
import * as authController from '../controllers/auth.controller.js';
import { authenticate } from '../middleware/auth.js';
import { loginIpLimiter, loginLimiter, registerLimiter } from '../middleware/rateLimiters.js';
import { validate } from '../middleware/validate.js';
import { loginSchema, registerSchema } from '../validators/auth.validators.js';

/**
 * /api/auth
 *
 * There is deliberately no admin registration route. Admins are created only
 * by the `seed:admin` script, which needs server access.
 */
export const authRouter = Router();

// Order: rate limit first (cheapest rejection), then validation, then handler.
authRouter.post(
  '/register',
  registerLimiter,
  validate({ body: registerSchema }),
  authController.register,
);
authRouter.post(
  '/login',
  loginIpLimiter,
  loginLimiter,
  validate({ body: loginSchema }),
  authController.login,
);
authRouter.get('/me', authenticate, authController.me);
