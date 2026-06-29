/**
 * src/app/(dashboard)/layout.tsx — auth-guarded shell wrapper (Server Component).
 */

import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { DashboardShell } from "@/components/DashboardShell";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const session = await auth();
  if (!session?.user) {
    redirect("/login");
  }
  return (
    <DashboardShell user={{ name: session.user.name ?? session.user.email ?? "User", role: session.user.role }}>
      {children}
    </DashboardShell>
  );
}
