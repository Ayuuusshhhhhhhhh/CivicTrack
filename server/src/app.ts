import cors from 'cors';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import morgan from 'morgan';
import { env } from './config/env.js';
import { isDatabaseConnected } from './config/db.js';
import { databaseUnavailable, errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { apiRouter } from './routes/index.js';
import { ApiError } from './utils/ApiError.js';

/**
 * Builds the Express app without starting a server. Keeping this separate
 * from server.ts lets integration tests (Phase 7) import the app directly
 * and call it with Supertest, without binding a port or a real database.
 */
export function createApp() {
  const app = express();

  // Required on hosts like Render/Railway that sit behind a proxy, so
  // rate limiting sees the real client IP instead of the proxy's.
  // TRUST_PROXY_HOPS is the number of proxies (1 by default).
  if (env.isProduction) app.set('trust proxy', env.TRUST_PROXY_HOPS);

  app.disable('x-powered-by');
  app.use(helmet());
  app.use(
    cors({
      origin(origin, callback) {
        // Allow same-origin / server-to-server requests (no Origin header)
        // and any explicitly configured frontend origin.
        if (!origin || env.corsOrigins.includes(origin)) return callback(null, true);
        callback(ApiError.forbidden(`Origin ${origin} is not allowed`));
      },
      credentials: false, // JWT travels in the Authorization header, not cookies
    }),
  );

  // Small JSON limit: images go through multipart uploads, never JSON.
  app.use(express.json({ limit: '100kb' }));
  app.use(express.urlencoded({ extended: false, limit: '100kb' }));

  if (!env.isTest) app.use(morgan(env.isProduction ? 'combined' : 'dev'));

  // Broad abuse protection for the whole API. Auth routes get a
  // stricter limiter of their own in Phase 2.
  app.use(
    '/api',
    rateLimit({
      windowMs: 15 * 60 * 1000,
      limit: 500,
      standardHeaders: 'draft-8',
      legacyHeaders: false,
      handler: (_req, _res, next) => next(ApiError.tooManyRequests()),
    }),
  );

  // While MongoDB is unreachable, answer 503 straight away instead of
  // letting each request wait ~10 s for Mongoose's command buffer to time
  // out. /api/health stays reachable so hosts can see the degraded state.
  app.use('/api', (req, _res, next) => {
    if (req.path === '/health' || isDatabaseConnected()) return next();
    next(databaseUnavailable());
  });
  app.use('/api', apiRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
