import { Router } from 'express';
import { isDatabaseConnected } from '../config/db.js';
import { env } from '../config/env.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { authRouter } from './auth.routes.js';
import { adminRouter } from './admin.routes.js';
import { complaintRouter } from './complaint.routes.js';

/**
 * Root API router, mounted at /api. Each feature gets its own router file
 * (auth.routes.ts, complaint.routes.ts, admin.routes.ts) registered here,
 * so app.ts never needs to know about individual endpoints.
 */
export const apiRouter = Router();

// Reports database status too. If MongoDB drops after startup, returning 503
// lets the hosting platform's health check notice.
apiRouter.get('/health', (_req, res) => {
  const dbUp = isDatabaseConnected();
  sendSuccess(
    res,
    {
      status: dbUp ? 'ok' : 'degraded',
      database: dbUp ? 'connected' : 'disconnected',
      imageUploads: env.isCloudinaryConfigured ? 'enabled' : 'disabled',
      uptime: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
    },
    { status: dbUp ? 200 : 503 },
  );
});

apiRouter.use('/auth', authRouter);
apiRouter.use('/complaints', complaintRouter);
apiRouter.use('/admin', adminRouter);
