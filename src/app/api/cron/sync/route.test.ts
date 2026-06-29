/**
 * src/app/api/cron/sync/route.test.ts — bearer-guarded scheduled sync.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

const syncFindFirst = vi.fn();
const runSync = vi.fn();
vi.mock("@/lib/db", () => ({ prisma: { syncRun: { findFirst: (...a: unknown[]) => syncFindFirst(...a) } } }));
vi.mock("@/lib/github/sync", () => ({ runSync: (...a: unknown[]) => runSync(...a) }));

import { POST } from "./route";
import { SyncTrigger } from "@/generated/prisma/enums";

const SECRET = "test-cron-secret";
const post = (auth?: string) =>
  new NextRequest("http://localhost/api/cron/sync", {
    method: "POST",
    headers: auth ? { authorization: auth } : {},
  });

beforeEach(() => {
  syncFindFirst.mockReset();
  runSync.mockReset();
  runSync.mockResolvedValue({ syncRunId: "s1" });
  process.env["CRON_SECRET"] = SECRET;
});

describe("POST /api/cron/sync", () => {
  it("401 without a token", async () => {
    expect((await POST(post())).status).toBe(401);
    expect(runSync).not.toHaveBeenCalled();
  });
  it("401 with a wrong token", async () => {
    expect((await POST(post("Bearer wrong"))).status).toBe(401);
  });
  it("429 when a sync is already running", async () => {
    syncFindFirst.mockResolvedValue({ id: "r" });
    expect((await POST(post(`Bearer ${SECRET}`))).status).toBe(429);
    expect(runSync).not.toHaveBeenCalled();
  });
  it("202 + syncRunId on a valid secret, with SCHEDULED trigger", async () => {
    syncFindFirst.mockResolvedValueOnce(null).mockResolvedValueOnce({ id: "new" });
    const res = await POST(post(`Bearer ${SECRET}`));
    expect(res.status).toBe(202);
    expect(await res.json()).toEqual({ syncRunId: "new" });
    expect(runSync).toHaveBeenCalledWith({ trigger: SyncTrigger.SCHEDULED });
  });

  // ── Edge cases ──────────────────────────────────────────────────────────────
  it("401 on a Bearer with no token value", async () => {
    expect((await POST(post("Bearer "))).status).toBe(401);
  });

  it("401 when CRON_SECRET is unset on the server", async () => {
    delete process.env["CRON_SECRET"];
    expect((await POST(post("Bearer anything"))).status).toBe(401);
    expect(runSync).not.toHaveBeenCalled();
  });
});
