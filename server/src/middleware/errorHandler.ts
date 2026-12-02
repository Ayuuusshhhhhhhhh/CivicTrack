import type { ErrorRequestHandler, RequestHandler } from 'express';
import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';
import type { ErrorBody } from '../utils/apiResponse.js';

export function databaseUnavailable() {
  return ApiError.serviceUnavailable(
    'DATABASE_UNAVAILABLE',
    'CivicTrack is temporarily unavailable. Please try again in a moment.',
  );
}

/**
 * Errors that mean MongoDB can't be reached right now (as opposed to a bug
 * or a bad query): no server selectable, connection dropped, or Mongoose
 * gave up waiting for a connection to buffer a command.
 */
export function isDatabaseUnavailableError(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  const names = [
    'MongooseServerSelectionError',
    'MongoServerSelectionError',
    'MongoNetworkError',
    'MongoNetworkTimeoutError',
    'MongoNotConnectedError',
    'MongoTopologyClosedError',
    'PoolClearedError',
    'PoolClearedOnNetworkError',
  ];
  if (names.includes(err.name)) return true;
  return err.name === 'MongooseError' && /buffering timed out/.test(err.message);
}

/**
 * express.json()/urlencoded() report problems as http-errors with a
 * `type` and a 4xx `status`. Without this they'd fall through to a 500.
 */
function bodyParserError(err: unknown): ApiError | null {
  if (typeof err !== 'object' || err === null || !('type' in err)) return null;
  const { type, status } = err as { type?: unknown; status?: unknown };
  if (typeof type !== 'string' || typeof status !== 'number' || status < 400 || status >= 500) {
    return null;
  }
  switch (type) {
    case 'entity.too.large':
      return ApiError.payloadTooLarge('Request body is too large');
    case 'entity.parse.failed':
      return ApiError.badRequest('Request body is not valid JSON');
    case 'charset.unsupported':
    case 'encoding.unsupported':
      return new ApiError(415, 'UNSUPPORTED_MEDIA_TYPE', 'Unsupported request body encoding');
    case 'request.aborted':
      return ApiError.badRequest('The request was aborted before it finished');
    default:
      return new ApiError(status, 'BAD_REQUEST', 'The request body could not be read');
  }
}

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
  const bodyError = bodyParserError(err);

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
  } else if (bodyError) {
    apiError = bodyError;
  } else if (isDatabaseUnavailableError(err)) {
    // Expected during an outage: log one line, not a stack trace per request.
    console.error(`[db] Request failed, database unavailable: ${(err as Error).message}`);
    apiError = databaseUnavailable();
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
