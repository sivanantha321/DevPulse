import { defineConfig } from "vitest/config";
import tsconfigPaths from "vite-tsconfig-paths";

/**
 * Integration test config.
 *
 * Runs in the Node environment (no jsdom) with a long timeout, against a real
 * Postgres test database. Only picks up *.integration.test.ts files. Coverage
 * is disabled here — unit coverage is enforced by the default config.
 */
export default defineConfig({
  plugins: [tsconfigPaths()],
  test: {
    environment: "node",
    globals: true,
    include: ["src/**/*.integration.test.ts"],
    testTimeout: 300_000,
    hookTimeout: 60_000,
    // Run serially — these tests share a database.
    fileParallelism: false,
  },
});
