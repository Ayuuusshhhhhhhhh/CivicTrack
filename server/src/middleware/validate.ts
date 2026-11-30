import type { RequestHandler } from 'express';
import type { z } from 'zod';
import { ApiError } from '../utils/ApiError.js';

interface RequestSchemas {
  body?: z.ZodType;
  params?: z.ZodType;
  query?: z.ZodType;
}

/** Turn zod issues into a flat, client-friendly list: [{ field, message }]. */
function formatIssues(issues: z.core.$ZodIssue[]) {
  return issues.map((issue) => ({
    field: issue.path.join('.') || '(root)',
    message: issue.message,
  }));
}

/**
 * Validate and sanitise request input before it reaches a controller.
 *
 * The parsed result replaces the raw input. Zod objects drop unknown keys by
 * default, so fields a client should never control (role, _id, createdAt…)
 * are gone before any handler sees them. This is the main defence against
 * mass assignment.
 */
export function validate(schemas: RequestSchemas): RequestHandler {
  return (req, _res, next) => {
    const issues: z.core.$ZodIssue[] = [];

    for (const key of ['body', 'params', 'query'] as const) {
      const schema = schemas[key];
      if (!schema) continue;

      const result = schema.safeParse(req[key] ?? {});
      if (!result.success) {
        issues.push(
          ...result.error.issues.map((issue) => ({ ...issue, path: [key, ...issue.path] })),
        );
        continue;
      }

      if (key === 'body') {
        req.body = result.data;
      } else {
        // req.query and req.params are getters in Express 5; redefine them.
        Object.defineProperty(req, key, { value: result.data, writable: true, enumerable: true });
      }
    }

    if (issues.length > 0) return next(ApiError.validation(formatIssues(issues)));
    next();
  };
}
