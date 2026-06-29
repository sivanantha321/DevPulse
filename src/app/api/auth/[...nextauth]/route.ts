/**
 * /api/auth/[...nextauth] — NextAuth catch-all (sign-in, sign-out, session, CSRF).
 */

import { handlers } from "@/auth";

export const { GET, POST } = handlers;
