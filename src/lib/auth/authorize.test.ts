/**
 * src/lib/auth/authorize.test.ts — credential authorization (prisma mocked).
 */

import { describe, it, expect, vi, beforeEach } from "vitest";

const findUnique = vi.fn();
const verifyPassword = vi.fn();
vi.mock("@/lib/db", () => ({ prisma: { user: { findUnique: (...a: unknown[]) => findUnique(...a) } } }));
vi.mock("./password", () => ({ verifyPassword: (...a: unknown[]) => verifyPassword(...a) }));

import { authorizeUser } from "./authorize";

const user = {
  id: "u1", email: "admin@devpulse.local", name: "Admin",
  role: "ADMIN", hashedPassword: "$argon2id$hash",
};

beforeEach(() => {
  findUnique.mockReset();
  verifyPassword.mockReset();
});

describe("authorizeUser", () => {
  it("returns null for non-string or empty creds", async () => {
    expect(await authorizeUser(undefined, "p")).toBeNull();
    expect(await authorizeUser("a@b.c", "")).toBeNull();
    expect(await authorizeUser(123, "p")).toBeNull();
  });

  it("returns null for an unknown user (no oracle)", async () => {
    findUnique.mockResolvedValue(null);
    expect(await authorizeUser("ghost@x.com", "p")).toBeNull();
    expect(verifyPassword).not.toHaveBeenCalled();
  });

  it("returns null when the password does not match", async () => {
    findUnique.mockResolvedValue(user);
    verifyPassword.mockResolvedValue(false);
    expect(await authorizeUser("admin@devpulse.local", "bad")).toBeNull();
  });

  it("returns the user (no hash) on success", async () => {
    findUnique.mockResolvedValue(user);
    verifyPassword.mockResolvedValue(true);
    expect(await authorizeUser("admin@devpulse.local", "good")).toEqual({
      id: "u1", email: "admin@devpulse.local", name: "Admin", role: "ADMIN",
    });
  });

  it("lowercases the email before lookup", async () => {
    findUnique.mockResolvedValue(user);
    verifyPassword.mockResolvedValue(true);
    await authorizeUser("Admin@DevPulse.Local", "good");
    expect(findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { email: "admin@devpulse.local" } }),
    );
  });
});
