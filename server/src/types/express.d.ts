import type { Role } from '../constants/roles.js';

/** The authenticated user attached to the request by the `authenticate` middleware. */
export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: Role;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}
