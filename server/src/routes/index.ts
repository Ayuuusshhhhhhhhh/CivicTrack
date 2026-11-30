import { Router } from 'express';
import { sendSuccess } from '../utils/apiResponse.js';

/**
 * Root API router, mounted at /api. Each feature gets its own router file
 * (auth.routes.ts, complaint.routes.ts, admin.routes.ts) registered here,
 * so app.ts never needs to know about individual endpoints.
 */
export const apiRouter = Router();

apiRouter.get('/health', (_req, res) => {
  sendSuccess(res, {
    status: 'ok',
    uptime: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
  });
});

// Phase 2: apiRouter.use('/auth', authRouter);
// Phase 3: apiRouter.use('/complaints', complaintRouter);
// Phase 6: apiRouter.use('/admin', adminRouter);
