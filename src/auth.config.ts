/**
 * src/auth.config.ts
 *
 * Edge-safe NextAuth configuration shared by middleware and the Node runtime.
 * Contains NO Node-only dependencies (no argon2, no Prisma) so it can run in
 * the Edge middleware. The Credentials provider with argon2 lives in auth.ts.
 */

import type { NextAuthConfig } from "next-auth";

export const authConfig = {
  // Accept either AUTH_SECRET (v5) or NEXTAUTH_SECRET (alias) for compatibility.
  secret: process.env["AUTH_SECRET"] ?? process.env["NEXTAUTH_SECRET"],
  trustHost: true,
  pages: {
    signIn: "/login",
  },
  session: { strategy: "jwt" },
  callbacks: {
    /**
     * Persist user id + role on the JWT at sign-in so middleware and server
     * code can authorize without a DB round-trip.
     */
    jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.role = (user as { role?: string }).role ?? "VIEWER";
      }
      return token;
    },
    /** Expose id + role on the session object. */
    session({ session, token }) {
      if (session.user) {
        session.user.id = token.id as string;
        session.user.role = (token.role as "ADMIN" | "VIEWER") ?? "VIEWER";
      }
      return session;
    },
  },
  providers: [], // Concrete providers attached in auth.ts (Node runtime).
} satisfies NextAuthConfig;
