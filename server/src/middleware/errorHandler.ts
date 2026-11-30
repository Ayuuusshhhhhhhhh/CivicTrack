import type { ErrorRequestHandler, RequestHandler } from 'express';
import { env } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';
import type { ErrorBody } from '../utils/apiResponse.js';

/** Catches requests that matched no route. Registered after all routers. */
export const notFoundHandler: RequestHandler = (req, _res, next) => {
  next(ApiError.notFound(`Route ${req.method} ${req.originalUrl} not found`));
};

/**
 * Central error handler. Express 5 forwards rejected promises from async
 * handlers here automatically, so controllers don't need try/catch wrappers.
 *
 * Phase 2/3 extend this to translate Mongoose, JWT and Multer errors.
 */
export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  let apiError: ApiError;

  if (err instanceof ApiError) {
    apiError = err;
  } else if (err instanceof SyntaxError && 'body' in err) {
    // Malformed JSON body from express.json()
    apiError = ApiError.badRequest('Request body is not valid JSON');
  } else {
    // Unexpected failure: log the real error, return a generic message.
    console.error(err);
    apiError = new ApiError(500, 'INTERNAL_ERROR', 'Something went wrong on our end');
  }

  const body: ErrorBody = {
    success: false,
    error: { code: apiError.code, message: apiError.message },
  };
  if (apiError.details !== undefined) body.error.details = apiError.details;

  // Stack traces help locally but must never leak in production.
  if (!env.isProduction && apiError.statusCode === 500 && err instanceof Error) {
    body.error.details = { stack: err.stack };
  }

  res.status(apiError.statusCode).json(body);
};
