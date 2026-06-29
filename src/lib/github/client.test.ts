/**
 * src/lib/github/client.test.ts — Octokit factory: token required + singleton.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { getGitHubClient } from "./client";

const globalForGitHub = globalThis as unknown as { githubClient: unknown };

beforeEach(() => {
  globalForGitHub.githubClient = undefined;
});
afterEach(() => {
  vi.unstubAllEnvs();
  globalForGitHub.githubClient = undefined;
});

describe("getGitHubClient", () => {
  it("throws when GITHUB_TOKEN is unset", () => {
    vi.stubEnv("GITHUB_TOKEN", "");
    expect(() => getGitHubClient()).toThrow(/GITHUB_TOKEN/);
  });

  it("creates a client and reuses it (singleton in dev)", () => {
    vi.stubEnv("GITHUB_TOKEN", "tok");
    vi.stubEnv("NODE_ENV", "development");
    const a = getGitHubClient();
    const b = getGitHubClient();
    expect(a).toBe(b);
  });
});
