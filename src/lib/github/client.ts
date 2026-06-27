/**
 * src/lib/github/client.ts
 *
 * Octokit client singleton for the GitHub REST API.
 *
 * Server-only: reads GITHUB_TOKEN from the environment. The token must never
 * be exposed to the client bundle (no NEXT_PUBLIC_ prefix).
 *
 * The client is configured with:
 *   - throttling plugin: respects primary and secondary rate limits, retrying
 *     a bounded number of times before giving up.
 *   - retry plugin: retries transient (5xx / network) failures.
 *
 * Like the Prisma client (src/lib/db), the instance is memoised across
 * Next.js hot-reloads in dev via a global to avoid creating many clients.
 */

import { Octokit } from "@octokit/rest";
import { throttling } from "@octokit/plugin-throttling";
import { retry } from "@octokit/plugin-retry";

/** Octokit instance type with the rest endpoint methods attached. */
export type GitHubClient = Octokit;

const ThrottledOctokit = Octokit.plugin(throttling, retry);

/** Maximum number of automatic retries when a rate limit is hit. */
const MAX_RATE_LIMIT_RETRIES = 3;

/** Endpoint metadata passed to the throttle handlers. */
interface ThrottleRequestOptions {
  method?: string;
  url?: string;
}

function createClient(): GitHubClient {
  const auth = process.env["GITHUB_TOKEN"];
  if (!auth) {
    throw new Error("GITHUB_TOKEN environment variable is not set.");
  }

  return new ThrottledOctokit({
    auth,
    throttle: {
      onRateLimit: (
        retryAfter: number,
        options: ThrottleRequestOptions,
        _octokit: unknown,
        retryCount: number,
      ) => {
        // Retry a bounded number of times on primary rate limit.
        if (retryCount < MAX_RATE_LIMIT_RETRIES) {
          console.warn(
            `Rate limit hit for ${options.method} ${options.url}; retrying after ${retryAfter}s (attempt ${retryCount + 1}).`,
          );
          return true;
        }
        console.error(
          `Rate limit retries exhausted for ${options.method} ${options.url}.`,
        );
        return false;
      },
      onSecondaryRateLimit: (
        retryAfter: number,
        options: ThrottleRequestOptions,
        _octokit: unknown,
        retryCount: number,
      ) => {
        // Secondary (abuse) limits: retry conservatively.
        if (retryCount < MAX_RATE_LIMIT_RETRIES) {
          console.warn(
            `Secondary rate limit hit for ${options.method} ${options.url}; retrying after ${retryAfter}s (attempt ${retryCount + 1}).`,
          );
          return true;
        }
        console.error(
          `Secondary rate limit retries exhausted for ${options.method} ${options.url}.`,
        );
        return false;
      },
    },
  });
}

// ---------------------------------------------------------------------------
// Singleton: reuse across Next.js hot-reloads in dev; fresh in production.
// ---------------------------------------------------------------------------
const globalForGitHub = globalThis as unknown as {
  githubClient: GitHubClient | undefined;
};

/**
 * Returns the shared Octokit client, creating it on first use.
 * Lazy so that importing this module never throws when GITHUB_TOKEN is unset
 * (e.g. during tests that pass an explicit client to fetchers).
 */
export function getGitHubClient(): GitHubClient {
  const existing = globalForGitHub.githubClient;
  if (existing) {
    return existing;
  }
  const client = createClient();
  if (process.env["NODE_ENV"] !== "production") {
    globalForGitHub.githubClient = client;
  }
  return client;
}
