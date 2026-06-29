/**
 * src/lib/api/cron-auth.test.ts — bearer-secret check.
 */

import { describe, it, expect } from "vitest";
import { isAuthorizedCron } from "./cron-auth";

describe("isAuthorizedCron", () => {
  it("accepts a correct Bearer token", () => {
    expect(isAuthorizedCron("Bearer s3cret", "s3cret")).toBe(true);
  });
  it("rejects a wrong token", () => {
    expect(isAuthorizedCron("Bearer nope", "s3cret")).toBe(false);
  });
  it("rejects a different-length token", () => {
    expect(isAuthorizedCron("Bearer short", "much-longer-secret")).toBe(false);
  });
  it("rejects a missing header", () => {
    expect(isAuthorizedCron(null, "s3cret")).toBe(false);
  });
  it("rejects a non-Bearer scheme", () => {
    expect(isAuthorizedCron("Basic s3cret", "s3cret")).toBe(false);
  });
  it("rejects when the secret is unset", () => {
    expect(isAuthorizedCron("Bearer s3cret", undefined)).toBe(false);
  });
});
