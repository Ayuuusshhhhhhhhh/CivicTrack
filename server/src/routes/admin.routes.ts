import { Router } from 'express';
import * as adminController from '../controllers/admin.controller.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { analyticsQuerySchema } from '../validators/admin.validators.js';

/**
 * /api/admin — admin-only reporting. Every route requires a valid token
 * and the admin role; citizens get 403, anonymous requests 401.
 * Complaint management itself lives in /api/complaints (admin routes there).
 */
export const adminRouter = Router();

adminRouter.use(authenticate, authorize('admin'));

adminRouter.get('/stats', adminController.stats);
adminRouter.get('/analytics', validate({ query: analyticsQuerySchema }), adminController.analytics);
