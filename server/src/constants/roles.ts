/** User roles. The single source of truth for model enums, JWT payloads and middleware. */
export const ROLES = ['citizen', 'admin'] as const;
export type Role = (typeof ROLES)[number];
