/**
 * src/lib/auth/authorize.ts
 *
 * Credential authorization: validates an email/password pair against the User
 * table using argon2. Pure of NextAuth so it can be unit-tested directly.
 * Returns the authenticated user (id, email, name, role) or null.
 */

import { prisma } from "@/lib/db";
import { verifyPassword } from "./password";
import { rateLimit, resetRateLimit } from "@/lib/api/rate-limit";

export interface AuthorizedUser {
  id: string;
  email: string;
  name: string;
  role: "ADMIN" | "VIEWER";
}

/** Max failed login attempts per email per window before lockout. */
const LOGIN_LIMIT = 5;
const LOGIN_WINDOW_MS = 15 * 60 * 1000;

/**
 * Resolves a user from email + password, or null when the credentials are
 * missing, the user is unknown, or the password does not match. Failure is
 * deliberately indistinguishable (no oracle for "unknown email" vs "bad pw").
 *
 * Throttled per-email to blunt brute-force and argon2 CPU-exhaustion: after
 * LOGIN_LIMIT attempts in the window, returns null without hashing. A
 * successful login clears the counter.
 */
export async function authorizeUser(
  email: unknown,
  password: unknown,
): Promise<AuthorizedUser | null> {
  if (typeof email !== "string" || typeof password !== "string") {
    return null;
  }
  if (email.length === 0 || password.length === 0) {
    return null;
  }

  const key = `login:${email.toLowerCase()}`;
  if (!rateLimit(key, LOGIN_LIMIT, LOGIN_WINDOW_MS).allowed) {
    // Too many attempts — refuse without touching argon2 or the DB.
    return null;
  }

  const user = await prisma.user.findUnique({
    where: { email: email.toLowerCase() },
    select: { id: true, email: true, name: true, role: true, hashedPassword: true },
  });
  if (!user) {
    return null;
  }

  const valid = await verifyPassword(user.hashedPassword, password);
  if (!valid) {
    return null;
  }

  resetRateLimit(key);
  return { id: user.id, email: user.email, name: user.name, role: user.role };
}
