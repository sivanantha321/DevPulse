/**
 * src/components/FilterBar.test.tsx — verifies filter changes update the URL.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { FilterBar } from "./FilterBar";
import type { RepositoryListItem } from "@/app/api/repositories/route";

const push = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push }),
  usePathname: () => "/",
  useSearchParams: () => new URLSearchParams("from=2025-06-01T00:00:00.000Z&to=2025-06-30T00:00:00.000Z"),
}));

const repos: RepositoryListItem[] = [
  { id: "r1", fullName: "acme/alpha", isPrivate: false, lastSyncedAt: null },
  { id: "r2", fullName: "acme/beta", isPrivate: true, lastSyncedAt: null },
];

const value = { from: "2025-06-01T00:00:00.000Z", to: "2025-06-30T00:00:00.000Z" };

beforeEach(() => push.mockReset());

describe("FilterBar", () => {
  it("renders repos and bucket options", () => {
    render(<FilterBar repos={repos} value={value} />);
    expect(screen.getByText("acme/alpha")).toBeInTheDocument();
    expect(screen.getByText("All repos")).toBeInTheDocument();
  });

  it("pushes a new URL with repoId when a repo is selected", () => {
    render(<FilterBar repos={repos} value={value} />);
    fireEvent.change(screen.getByDisplayValue("All repos"), { target: { value: "r2" } });
    expect(push).toHaveBeenCalledOnce();
    expect(push.mock.calls[0]?.[0] ?? "").toContain("repoId=r2");
  });

  it("pushes granularity=week when bucket changes", () => {
    render(<FilterBar repos={repos} value={value} />);
    fireEvent.change(screen.getByDisplayValue("Daily"), { target: { value: "week" } });
    expect(push.mock.calls[0]?.[0] ?? "").toContain("granularity=week");
  });
});
