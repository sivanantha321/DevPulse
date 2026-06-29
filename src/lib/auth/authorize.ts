/**
 * src/lib/auth/authorize.ts
 *
 * Credential authorization: validates an email/password pair against the User
 * table using argon2. Pure of NextAuth so it can be unit-tested directly.
 * Returns the authenticated user (id, email, name, role) or null.
 */

import { prisma } from "@/lib/db";
import { verifyPassword } from "./password";

export interface AuthorizedUser {
  id: string;
  email: string;
  name: string;
  role: "ADMIN" | "VIEWER";
}

/**
 * Resolves a user from email + password, or null when the credentials are
 * missing, the user is unknown, or the password does not match. Failure is
 * deliberately indistinguishable (no oracle for "unknown email" vs "bad pw").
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

  return { id: user.id, email: user.email, name: user.name, role: user.role };
}
