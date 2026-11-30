import { z } from 'zod';

/**
 * Email: trimmed and lowercased before validation, so " Jane@Example.COM "
 * and "jane@example.com" are the same account.
 */
export const emailSchema = z
  .string({ error: 'Email is required' })
  .trim()
  .toLowerCase()
  .max(254, 'Email is too long')
  .pipe(z.email({ error: 'Enter a valid email address' }));

/**
 * Password rules for new passwords.
 * - 8+ characters with at least one letter and one number.
 * - At most 72 bytes: bcrypt ignores everything after byte 72, so a longer
 *   password would give a false sense of security.
 * Passwords are deliberately NOT trimmed; spaces are valid characters.
 */
export const newPasswordSchema = z
  .string({ error: 'Password is required' })
  .min(8, 'Password must be at least 8 characters')
  .refine((value) => Buffer.byteLength(value, 'utf8') <= 72, 'Password must be at most 72 bytes')
  .refine((value) => /[A-Za-z]/.test(value), 'Password must contain at least one letter')
  .refine((value) => /\d/.test(value), 'Password must contain at least one number');

export const nameSchema = z
  .string({ error: 'Name is required' })
  .trim()
  .min(2, 'Name must be at least 2 characters')
  .max(80, 'Name must be at most 80 characters');

/**
 * Registration accepts exactly name, email and password. Anything else in
 * the body (including "role") is stripped by zod and never reaches the
 * service.
 */
export const registerSchema = z.object({
  name: nameSchema,
  email: emailSchema,
  password: newPasswordSchema,
});

/**
 * Login only checks that a password was sent. Strength rules aren't applied
 * here: they'd leak policy details and could lock out accounts created
 * under older rules (e.g. a seeded admin).
 */
export const loginSchema = z.object({
  email: emailSchema,
  password: z
    .string({ error: 'Password is required' })
    .min(1, 'Password is required')
    .max(1024, 'Password is too long'),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
