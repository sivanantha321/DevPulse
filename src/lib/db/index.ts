/**
 * src/lib/db/index.ts
 *
 * Prisma client singleton.
 *
 * Prisma v7 requires a driver adapter for direct Postgres connections.
 * We use @prisma/adapter-pg with the `pg` Pool.
 *
 * Next.js hot-reloads modules in `next dev`, which would create a fresh
 * PrismaClient (and a fresh connection pool) on every reload.  The global
 * trick preserves one instance across reloads while still being GC-able
 * in test environments.
 *
 * Reference: https://www.prisma.io/docs/guides/other/troubleshooting-orm/help-articles/nextjs-prisma-client-dev-practices
 */

import { Pool } from "pg";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";

// ---------------------------------------------------------------------------
// Create a shared pg Pool.  In production the pool is kept alive for the
// lifetime of the process; in dev it is reused across hot-reloads via the
// global singleton pattern below.
// ---------------------------------------------------------------------------
function createPool(): Pool {
  const connectionString = process.env["DATABASE_URL"];
  if (!connectionString) {
    throw new Error("DATABASE_URL environment variable is not set.");
  }
  return new Pool({ connectionString });
}

function createPrismaClient(): PrismaClient {
  const pool = createPool();
  const adapter = new PrismaPg(pool);
  return new PrismaClient({
    adapter,
    log:
      process.env["NODE_ENV"] === "development"
        ? ["query", "error", "warn"]
        : ["error"],
  });
}

// ---------------------------------------------------------------------------
// Singleton: reuse across Next.js hot-reloads in dev; fresh in production.
//
// The client is created lazily on first use (via the Proxy below) rather than
// at import time. This lets modules that import `prisma` — e.g. the metrics
// layer — be imported in unit tests without a DATABASE_URL, as long as no
// query is actually executed. Mirrors the lazy getGitHubClient() pattern.
// ---------------------------------------------------------------------------
const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

function getClient(): PrismaClient {
  const existing = globalForPrisma.prisma;
  if (existing) {
    return existing;
  }
  const client = createPrismaClient();
  if (process.env["NODE_ENV"] !== "production") {
    globalForPrisma.prisma = client;
  }
  return client;
}

/**
 * The shared Prisma client. Backed by a lazy Proxy: the underlying client (and
 * its connection pool) is created on first property access, not at import time.
 */
export const prisma: PrismaClient = new Proxy({} as PrismaClient, {
  get(_target, prop, receiver) {
    const client = getClient();
    const value = Reflect.get(client, prop, receiver);
    return typeof value === "function" ? value.bind(client) : value;
  },
});
