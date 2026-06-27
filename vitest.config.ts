import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import tsconfigPaths from "vite-tsconfig-paths";

export default defineConfig({
  plugins: [react(), tsconfigPaths()],
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./src/test/setup.ts"],
    // Exclude Next.js build output, Playwright, and integration tests.
    // Integration tests (*.integration.test.ts) require a live database and
    // run via the separate vitest.integration.config.ts (npm run test:integration).
    exclude: ["node_modules", ".next", "tests-e2e", "**/*.integration.test.ts"],
    coverage: {
      provider: "v8",
      include: ["src/lib/**", "src/app/api/**"],
      exclude: [
        "src/lib/db/index.ts",
        "**/*.test.{ts,tsx}",
        "**/*.d.ts",
        "**/*.integration.test.ts",
      ],
      thresholds: {
        lines: 80,
        branches: 80,
        functions: 80,
        statements: 80,
      },
      reporter: ["text", "lcov", "html"],
    },
  },
});
