/** Mirrors server/src/models/User.ts → PublicUser. Dates arrive as ISO strings. */
export type Role = 'citizen' | 'admin';

export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
  /** Public demo account (read-only admin or photo-less shared citizen). */
  isDemo: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AuthResponse {
  user: User;
  token: string;
}

export interface RegisterPayload {
  name: string;
  email: string;
  password: string;
}

export interface LoginPayload {
  email: string;
  password: string;
}
