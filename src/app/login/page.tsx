/**
 * /login — credentials sign-in page (Server Component shell).
 */

import { Suspense } from "react";
import { LoginForm } from "@/components/auth/LoginForm";

export default function LoginPage() {
  return (
    <main className="flex min-h-full items-center justify-center bg-gray-50 p-6 dark:bg-gray-950">
      <div className="w-full max-w-sm rounded-lg border border-gray-200 bg-white p-8 shadow-sm dark:border-gray-800 dark:bg-gray-900">
        <h1 className="mb-1 text-2xl font-semibold text-gray-900 dark:text-gray-100">DevPulse</h1>
        <p className="mb-6 text-sm text-gray-500 dark:text-gray-400">Sign in to continue</p>
        <Suspense>
          <LoginForm />
        </Suspense>
      </div>
    </main>
  );
}
