import nextPlugin from "@next/eslint-plugin-next";
import tsPlugin from "@typescript-eslint/eslint-plugin";
import tsParser from "@typescript-eslint/parser";
import prettierConfig from "eslint-config-prettier";

/** @type {import("eslint").Linter.Config[]} */
const eslintConfig = [
  {
    // Ignore generated files — they are auto-created by Prisma and must not be linted
    ignores: ["src/generated/**"],
  },
  {
    // Apply to all TS/TSX source files
    files: ["src/**/*.{ts,tsx}"],
    languageOptions: {
      parser: tsParser,
      parserOptions: {
        project: "./tsconfig.json",
      },
    },
    plugins: {
      "@next/next": nextPlugin,
      "@typescript-eslint": tsPlugin,
    },
    rules: {
      // Next.js recommended rules
      ...nextPlugin.configs.recommended.rules,
      ...nextPlugin.configs["core-web-vitals"].rules,
      // TypeScript strict rules aligned with CLAUDE.md
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/no-non-null-assertion": "warn",
      "@typescript-eslint/consistent-type-imports": ["error", { prefer: "type-imports" }],
      // General quality rules
      "no-console": ["warn", { allow: ["warn", "error"] }],
    },
  },
  {
    // Integration tests legitimately log diagnostic output (row counts, timings).
    files: ["src/**/*.integration.test.ts"],
    rules: {
      "no-console": "off",
    },
  },
  // Prettier must be last — disables formatting rules that conflict
  prettierConfig,
];

export default eslintConfig;
