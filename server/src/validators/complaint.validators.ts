import { z } from 'zod';
import {
  COMPLAINT_CATEGORIES,
  COMPLAINT_ID_PATTERN,
  COMPLAINT_STATUSES,
  DEPARTMENTS,
} from '../constants/complaints.js';

/**
 * Request schemas for /api/complaints. Every object is a plain z.object,
 * which strips unknown keys. That's how citizens are prevented from setting
 * status, citizen, complaintId, department, remarks or image fields.
 */

const remarksSchema = z
  .string()
  .trim()
  .min(1, 'Remarks cannot be empty')
  .max(1000, 'Remarks must be at most 1000 characters');

// Multipart forms send "" for untouched optional fields; treat it as absent.
const optionalText = (max: number, label: string) =>
  z.preprocess(
    (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
    z.string().trim().max(max, `${label} must be at most ${max} characters`).optional(),
  );

export const createComplaintSchema = z.object({
  title: z
    .string({ error: 'Title is required' })
    .trim()
    .min(5, 'Title must be at least 5 characters')
    .max(120, 'Title must be at most 120 characters'),
  description: z
    .string({ error: 'Description is required' })
    .trim()
    .min(20, 'Please describe the issue in at least 20 characters')
    .max(2000, 'Description must be at most 2000 characters'),
  category: z.enum(COMPLAINT_CATEGORIES, { error: 'Choose a valid category' }),
  address: z
    .string({ error: 'Address is required' })
    .trim()
    .min(5, 'Address must be at least 5 characters')
    .max(300, 'Address must be at most 300 characters'),
  locationDetails: optionalText(300, 'Location details'),
});

/**
 * Optional Idempotency-Key header for POST /complaints. Clients send a
 * random UUID; we accept 16-128 URL-safe characters so other generators
 * work too, but nothing that could be confused with a query operator.
 */
export const idempotencyKeySchema = z
  .string()
  .regex(
    /^[A-Za-z0-9_-]{16,128}$/,
    'Idempotency-Key must be 16-128 characters: letters, digits, "-" or "_"',
  )
  .optional();

export const complaintIdParamsSchema = z.object({
  complaintId: z
    .string()
    .trim()
    .toUpperCase()
    .regex(COMPLAINT_ID_PATTERN, 'Complaint ID must look like CIV-2026-000001'),
});

/** Query strings: Express 5's default parser yields strings (or arrays for repeats). */
const pageSchema = z.coerce.number().int().min(1).max(10_000).default(1);
const limitSchema = z.coerce.number().int().min(1).max(50).default(10);
const searchSchema = optionalText(100, 'Search');

/**
 * Dates: a real calendar date "2026-03-01" (read as UTC midnight) or a full
 * ISO 8601 timestamp with a time zone ("2026-03-01T18:30:00.000Z",
 * "...+05:30"). Anything looser ("5", "March 1", "2026-02-31") is rejected
 * instead of being silently reinterpreted by JavaScript's Date parser.
 */
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
function isRealDate(ymd: string): boolean {
  const [y, m, d] = ymd.split('-').map(Number) as [number, number, number];
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}
const dateSchema = z.preprocess(
  (value) => (value === '' ? undefined : value),
  z
    .union([z.iso.date(), z.iso.datetime({ offset: true })], {
      error: 'Must be a date (YYYY-MM-DD) or an ISO 8601 timestamp',
    })
    .refine((value) => !DATE_ONLY.test(value) || isRealDate(value), 'Must be a real calendar date')
    .transform((value) => new Date(DATE_ONLY.test(value) ? `${value}T00:00:00Z` : value))
    .optional(),
);

const listBase = {
  page: pageSchema,
  limit: limitSchema,
  status: z.enum(COMPLAINT_STATUSES).optional(),
  category: z.enum(COMPLAINT_CATEGORIES).optional(),
  search: searchSchema,
  sortBy: z.enum(['createdAt', 'updatedAt', 'status', 'category']).default('createdAt'),
  order: z.enum(['asc', 'desc']).default('desc'),
};

export const listMyComplaintsQuerySchema = z.object(listBase);

export const listAllComplaintsQuerySchema = z
  .object({
    ...listBase,
    department: z.enum([...DEPARTMENTS, 'unassigned']).optional(),
    from: dateSchema,
    to: dateSchema,
  })
  .refine((q) => !q.from || !q.to || q.from <= q.to, {
    path: ['to'],
    message: '"to" must be on or after "from"',
  });

export const updateStatusSchema = z.object({
  status: z.enum(COMPLAINT_STATUSES, { error: 'Choose a valid status' }),
  remarks: remarksSchema.optional(),
});

export const assignDepartmentSchema = z.object({
  department: z.enum(DEPARTMENTS, { error: 'Choose a valid department' }),
});

export const updateRemarksSchema = z.object({
  remarks: remarksSchema,
});

export type CreateComplaintInput = z.infer<typeof createComplaintSchema>;
export type ListMyComplaintsQuery = z.infer<typeof listMyComplaintsQuerySchema>;
export type ListAllComplaintsQuery = z.infer<typeof listAllComplaintsQuerySchema>;
export type UpdateStatusInput = z.infer<typeof updateStatusSchema>;
export type AssignDepartmentInput = z.infer<typeof assignDepartmentSchema>;
export type UpdateRemarksInput = z.infer<typeof updateRemarksSchema>;
