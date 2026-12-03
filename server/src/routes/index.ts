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

// Off by default. Returns only the caller's own address, as the API sees it,
// so TRUST_PROXY_HOPS can be checked against https://api.ipify.org.
if (env.CLIENT_IP_CHECK) {
  apiRouter.get('/health/client-ip', (req, res) => {
    sendSuccess(res, { ip: req.ip ?? null, trustProxyHops: env.TRUST_PROXY_HOPS });
  });
}

apiRouter.use('/auth', authRouter);
apiRouter.use('/complaints', complaintRouter);
apiRouter.use('/admin', adminRouter);
