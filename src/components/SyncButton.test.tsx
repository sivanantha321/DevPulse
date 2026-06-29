/**
 * src/components/SyncButton.test.tsx — admin sync trigger + status display.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";

const mutate = vi.fn();
let swrData: { latest: { status: string; finishedAt: string | null } | null } | undefined;
vi.mock("swr", () => ({ default: () => ({ data: swrData, mutate }) }));

import { SyncButton } from "./SyncButton";

beforeEach(() => {
  mutate.mockReset();
  swrData = { latest: null };
  vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, status: 202 }) as Response));
});

describe("SyncButton", () => {
  it("hides the trigger for non-admins", () => {
    render(<SyncButton isAdmin={false} />);
    expect(screen.queryByRole("button", { name: /sync now/i })).toBeNull();
  });

  it("admin can trigger a sync (POST /api/sync)", async () => {
    render(<SyncButton isAdmin />);
    fireEvent.click(screen.getByRole("button", { name: /sync now/i }));
    await waitFor(() => expect(fetch).toHaveBeenCalledWith("/api/sync", { method: "POST" }));
    expect(mutate).toHaveBeenCalled();
  });

  it("disables while a sync is RUNNING", () => {
    swrData = { latest: { status: "RUNNING", finishedAt: null } };
    render(<SyncButton isAdmin />);
    expect(screen.getByRole("button", { name: /syncing/i })).toBeDisabled();
  });

  it("shows an error when the trigger is rate-limited (429)", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: false, status: 429 }) as Response));
    render(<SyncButton isAdmin />);
    fireEvent.click(screen.getByRole("button", { name: /sync now/i }));
    await waitFor(() => expect(screen.getByText(/already running/i)).toBeInTheDocument());
  });
});
