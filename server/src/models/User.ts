import bcrypt from 'bcrypt';
import { Schema, model, type HydratedDocument, type Model, type Types } from 'mongoose';
import { env } from '../config/env.js';
import { ROLES, type Role } from '../constants/roles.js';

export interface IUser {
  name: string;
  email: string;
  /** bcrypt hash. Never the plain password once saved. */
  password: string;
  role: Role;
  /**
   * Public demo account (set only by the demo seed, never by any API).
   * Demo admins are read-only and only see synthetic data; demo citizens
   * can't upload photos. See services/demo.ts.
   */
  isDemo: boolean;
  createdAt: Date;
  updatedAt: Date;
}

interface IUserMethods {
  comparePassword(candidate: string): Promise<boolean>;
}

type UserModel = Model<IUser, object, IUserMethods>;
export type UserDocument = HydratedDocument<IUser, IUserMethods>;

/** The only user fields the API is allowed to return. */
export interface PublicUser {
  id: string;
  name: string;
  email: string;
  role: Role;
  isDemo: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const userSchema = new Schema<IUser, UserModel, IUserMethods>(
  {
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
      minlength: [2, 'Name must be at least 2 characters'],
      maxlength: [80, 'Name must be at most 80 characters'],
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      // Normalised at the model level too, so every write path (API, seed
      // script, future admin tools) stores the same canonical form.
      trim: true,
      lowercase: true,
      maxlength: 254,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Email is invalid'],
    },
    password: {
      type: String,
      required: [true, 'Password is required'],
      // Excluded from every query unless explicitly requested with
      // .select('+password'), which only the login flow does.
      select: false,
    },
    role: {
      type: String,
      enum: ROLES,
      default: 'citizen',
      required: true,
    },
    isDemo: { type: Boolean, default: false },
  },
  { timestamps: true },
);

// Unique index enforced by MongoDB itself. This is what actually prevents
// duplicate accounts when two registrations race; the "email taken" check
// in the service only gives a friendlier message in the common case.
userSchema.index({ email: 1 }, { unique: true });

// Hash on save whenever the password was set or changed. Keeping this in the
// model means no code path can accidentally store a plain-text password.
userSchema.pre('save', async function () {
  if (!this.isModified('password')) return;
  this.password = await bcrypt.hash(this.password, env.BCRYPT_SALT_ROUNDS);
});

userSchema.methods.comparePassword = function (candidate: string) {
  return bcrypt.compare(candidate, this.password);
};

export const User = model<IUser, UserModel>('User', userSchema);

/**
 * Explicit allowlist serializer. Building the response from named fields
 * (instead of deleting secrets from a full document) means new sensitive
 * fields added later are hidden by default.
 */
export function toPublicUser(user: {
  _id: Types.ObjectId;
  name: string;
  email: string;
  role: Role;
  isDemo?: boolean;
  createdAt: Date;
  updatedAt: Date;
}): PublicUser {
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    role: user.role,
    isDemo: user.isDemo === true,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}
