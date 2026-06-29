/**
 * src/auth.ts
 *
 * NextAuth v5 (Node runtime) — full config with the Credentials provider.
 * Imports the edge-safe base config and attaches argon2-backed authorization.
 * Exports `auth` (server-side session reader), `signIn`, `signOut`, handlers.
 */

import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { authConfig } from "./auth.config";
import { authorizeUser } from "@/lib/auth/authorize";

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  providers: [
    Credentials({
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      authorize: (creds) => authorizeUser(creds?.email, creds?.password),
    }),
  ],
});
