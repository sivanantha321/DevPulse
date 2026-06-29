/**
 * src/lib/auth/password.ts
 *
 * Password hashing/verification using argon2id. Isolated so it can be unit
 * tested and reused by the seed script and credential verification.
 */

import argon2 from "argon2";

/** Hashes a plaintext password with argon2id (argon2 default). */
export function hashPassword(plain: string): Promise<string> {
  return argon2.hash(plain, { type: argon2.argon2id });
}

/**
 * Verifies a plaintext password against an argon2 hash. Returns false on any
 * malformed hash rather than throwing, so a corrupt record can't 500 login.
 */
export async function verifyPassword(hash: string, plain: string): Promise<boolean> {
  try {
    return await argon2.verify(hash, plain);
  } catch {
    return false;
  }
}
