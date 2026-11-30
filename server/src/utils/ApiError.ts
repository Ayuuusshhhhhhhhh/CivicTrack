/**
 * An error that is safe to show to the client.
 *
 * Controllers and services throw ApiError for expected failures (bad input,
 * missing record, forbidden access). Anything else is treated as an
 * unexpected 500 by the central error handler and its details are hidden.
 */
export class ApiError extends Error {
  readonly statusCode: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(statusCode: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }

  static badRequest(message = 'Bad request', details?: unknown) {
    return new ApiError(400, 'BAD_REQUEST', message, details);
  }

  static validation(details: unknown, message = 'Validation failed') {
    return new ApiError(422, 'VALIDATION_ERROR', message, details);
  }

  /**
   * 401: the caller is not (or no longer) authenticated. `code` lets the
   * client tell cases apart, e.g. TOKEN_EXPIRED -> "session expired" message.
   */
  static unauthorized(message = 'Authentication required', code = 'UNAUTHORIZED') {
    return new ApiError(401, code, message);
  }

  static forbidden(message = 'You do not have permission to perform this action') {
    return new ApiError(403, 'FORBIDDEN', message);
  }

  static notFound(message = 'Resource not found') {
    return new ApiError(404, 'NOT_FOUND', message);
  }

  /** 409: the request conflicts with the resource's current state. */
  static conflict(message: string, code = 'CONFLICT') {
    return new ApiError(409, code, message);
  }

  static tooManyRequests(message = 'Too many requests, please try again later') {
    return new ApiError(429, 'TOO_MANY_REQUESTS', message);
  }

  static payloadTooLarge(message: string) {
    return new ApiError(413, 'PAYLOAD_TOO_LARGE', message);
  }

  /** A dependency (e.g. Cloudinary) failed while handling the request. */
  static badGateway(code: string, message: string) {
    return new ApiError(502, code, message);
  }

  /** A feature is turned off or temporarily unavailable. */
  static serviceUnavailable(code: string, message: string) {
    return new ApiError(503, code, message);
  }
}
