/**
 * src/lib/api/fetcher.test.ts — jsonFetcher success + error parsing.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { jsonFetcher, FetchError } from "./fetcher";

beforeEach(() => vi.unstubAllGlobals());

describe("jsonFetcher", () => {
  it("parses JSON on 2xx", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, json: async () => ({ a: 1 }) }) as unknown as Response));
    expect(await jsonFetcher<{ a: number }>("/x")).toEqual({ a: 1 });
  });

  it("throws FetchError with message from error body", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: false, status: 400, json: async () => ({ error: { message: "bad" } }) }) as unknown as Response));
    await expect(jsonFetcher("/x")).rejects.toMatchObject({ status: 400, message: "bad" });
  });

  it("falls back to a default message on non-JSON error", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: false, status: 500, json: async () => { throw new Error("nope"); } }) as unknown as Response));
    const err = (await jsonFetcher("/x").catch((e) => e)) as FetchError;
    expect(err).toBeInstanceOf(FetchError);
    expect(err.status).toBe(500);
  });
});
