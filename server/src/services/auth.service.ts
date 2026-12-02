import bcrypt from 'bcrypt';
import { env } from '../config/env.js';
import { User, toPublicUser, type PublicUser } from '../models/User.js';
import { ApiError } from '../utils/ApiError.js';
import { signAccessToken } from '../utils/jwt.js';
import type { LoginInput, RegisterInput } from '../validators/auth.validators.js';

export interface AuthResult {
  user: PublicUser;
  token: string;
}

function issueAuthResult(user: Parameters<typeof toPublicUser>[0]): AuthResult {
  return {
    user: toPublicUser(user),
    token: signAccessToken({ sub: user._id.toString(), role: user.role }),
  };
}

/** True if a MongoDB duplicate-key error (E11000) was raised. */
function isDuplicateKeyError(err: unknown): boolean {
  return typeof err === 'object' && err !== null && 'code' in err && err.code === 11000;
}

/**
 * Create a citizen account and sign the user in.
 *
 * The role is hard-coded here. The validator has already stripped any `role`
 * from the request body; setting it explicitly as well means that even if
 * the validator is changed, registration can never create an admin.
 */
export async function registerCitizen(input: RegisterInput): Promise<AuthResult> {
  if (await User.exists({ email: input.email })) {
    throw ApiError.conflict('An account with this email already exists');
  }

  try {
    const user = await User.create({
      name: input.name,
      email: input.email,
      password: input.password, // hashed by the model's pre-save hook
      role: 'citizen',
    });
    return issueAuthResult(user);
  } catch (err) {
    // Two simultaneous registrations can both pass the exists() check; the
    // unique index rejects the second one.
    if (isDuplicateKeyError(err)) {
      throw ApiError.conflict('An account with this email already exists');
    }
    throw err;
  }
}

/**
 * A real bcrypt hash of a random value, computed once. When the email
 * doesn't exist we still run bcrypt.compare against it, so "unknown email"
 * and "wrong password" take the same time and return the same message.
 * Attackers can't use response timing to find registered emails.
 */
//
// Computed on first use, not at import: a native bcrypt job started at
// import time could still be running when a short-lived process (a test
// worker, a script) exits, which crashes Node on Windows (0xC0000409).
let dummyHashPromise: Promise<string> | undefined;
const dummyHash = () =>
  (dummyHashPromise ??= bcrypt.hash(crypto.randomUUID(), env.BCRYPT_SALT_ROUNDS));

export async function login(input: LoginInput): Promise<AuthResult> {
  const user = await User.findOne({ email: input.email }).select('+password');

  const passwordMatches = user
    ? await user.comparePassword(input.password)
    : await bcrypt.compare(input.password, await dummyHash());

  if (!user || !passwordMatches) {
    throw ApiError.unauthorized('Invalid email or password', 'INVALID_CREDENTIALS');
  }

  return issueAuthResult(user);
}

export async function getUserById(id: string): Promise<PublicUser> {
  const user = await User.findById(id).lean();
  if (!user) throw ApiError.notFound('User not found');
  return toPublicUser(user);
}
