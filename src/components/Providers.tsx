"use client";

/**
 * src/components/Providers.tsx — client providers (NextAuth session context).
 */

import { SessionProvider } from "next-auth/react";
import type { ReactNode } from "react";

export function Providers({ children }: { children: ReactNode }) {
  return <SessionProvider>{children}</SessionProvider>;
}
