import { z } from 'zod';
import { daysBetween, isValidTimeZone } from '../utils/timezone.js';

/** Calendar date, YYYY-MM-DD, that actually exists (rejects 2026-02-30). */
const calendarDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Must be a date in YYYY-MM-DD format')
  .refine((value) => {
    const date = new Date(`${value}T00:00:00Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
  }, 'Must be a real calendar date');

export const MAX_RANGE_DAYS = 366;

/**
 * GET /api/admin/analytics query.
 * from/to are inclusive calendar dates in `tz`. Defaults (last 30 days,
 * UTC) are filled in by the service, so the validator only checks shape.
 */
export const analyticsQuerySchema = z
  .object({
    from: calendarDate.optional(),
    to: calendarDate.optional(),
    tz: z
      .string()
      .trim()
      .max(64)
      .refine(isValidTimeZone, 'Must be a valid IANA time zone, e.g. Asia/Kolkata')
      .default('UTC'),
  })
  .refine((q) => !q.from || !q.to || q.from <= q.to, {
    path: ['to'],
    message: '"to" must be on or after "from"',
  })
  .refine((q) => !q.from || !q.to || daysBetween(q.from, q.to) < MAX_RANGE_DAYS, {
    path: ['from'],
    message: `Date range can be at most ${MAX_RANGE_DAYS} days`,
  });

export type AnalyticsQuery = z.infer<typeof analyticsQuerySchema>;
