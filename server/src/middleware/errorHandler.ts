import type { ErrorRequestHandler, RequestHandler } from 'express';
import mongoose from 'mongoose';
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
 * Known library errors are translated into ApiErrors here, so services can
 * let them bubble up. JWT errors are translated in utils/jwt.ts; Phase 3
 * adds Multer errors.
 */
export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  let apiError: ApiError;

  if (err instanceof ApiError) {
    apiError = err;
  } else if (err instanceof SyntaxError && 'body' in err) {
    // Malformed JSON body from express.json()
    apiError = ApiError.badRequest('Request body is not valid JSON');
  } else if (err instanceof mongoose.Error.ValidationError) {
    // A schema rule rejected the document (zod normally catches this first).
    apiError = ApiError.validation(
      Object.values(err.errors).map((e) => ({ field: e.path, message: e.message })),
    );
  } else if (err instanceof mongoose.Error.CastError) {
    // e.g. GET /complaints/not-an-object-id
    apiError = ApiError.badRequest(`Invalid value for ${err.path}`);
  } else if (typeof err === 'object' && err !== null && 'code' in err && err.code === 11000) {
    // Unique index violation. The key names are not exposed to the client.
    apiError = ApiError.conflict('A record with these details already exists');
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
