/**
 * src/types/next-auth.d.ts
 *
 * Module augmentation: add `id` and `role` to the NextAuth Session, User, and
 * JWT so server code and middleware are typed without `any`.
 */

import type { DefaultSession } from "next-auth";

declare module "next-auth" {
  interface Session {
    user: { id: string; role: "ADMIN" | "VIEWER" } & DefaultSession["user"];
  }
  interface User {
    role: "ADMIN" | "VIEWER";
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    id: string;
    role: "ADMIN" | "VIEWER";
  }
}
