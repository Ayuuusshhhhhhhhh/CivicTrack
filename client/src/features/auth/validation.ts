/**
 * Client-side checks that mirror server/src/validators/auth.validators.ts.
 * They give instant feedback; the server re-validates everything anyway,
 * and its 422 field errors are shown in the same places.
 */

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateEmail(value: string): string | undefined {
  const email = value.trim();
  if (!email) return 'Email is required';
  if (email.length > 254 || !EMAIL_RE.test(email)) return 'Enter a valid email address';
}

export function validateName(value: string): string | undefined {
  const name = value.trim();
  if (!name) return 'Name is required';
  if (name.length < 2) return 'Name must be at least 2 characters';
  if (name.length > 80) return 'Name must be at most 80 characters';
}

/** Rules for a new password, also rendered as a live checklist. */
export const PASSWORD_RULES = [
  { id: 'length', label: 'At least 8 characters', test: (v: string) => v.length >= 8 },
  { id: 'letter', label: 'At least one letter', test: (v: string) => /[A-Za-z]/.test(v) },
  { id: 'number', label: 'At least one number', test: (v: string) => /\d/.test(v) },
] as const;

export function validateNewPassword(value: string): string | undefined {
  if (!value) return 'Password is required';
  const failed = PASSWORD_RULES.find((rule) => !rule.test(value));
  if (failed) return `Password needs: ${failed.label.toLowerCase()}`;
  // bcrypt only uses the first 72 bytes.
  if (new TextEncoder().encode(value).length > 72) return 'Password must be at most 72 bytes';
}

export function validateLoginPassword(value: string): string | undefined {
  if (!value) return 'Password is required';
}
