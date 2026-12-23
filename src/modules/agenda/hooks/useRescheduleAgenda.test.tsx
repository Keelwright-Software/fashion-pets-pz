import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";

import { ApiError } from "@/modules/shared/lib/api-client";

import { useRescheduleAgenda } from "./useRescheduleAgenda";

const previewAgenda = vi.fn();
const runAgenda = vi.fn();

vi.mock("@/modules/shared/lib/scheduling-api", () => ({
  schedulingApi: {
    previewAgenda: (...args: unknown[]) => previewAgenda(...args),
    runAgenda: (...args: unknown[]) => runAgenda(...args),
  },
}));

vi.mock("@/modules/shared/lib/supabase-client", () => ({
  supabase: { auth: { getSession: () => Promise.resolve({ data: { session: null } }) } },
}));

function createWrapper() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  };
}

const PREVIEW = {
  years: [2027],
  toDelete: 20,
  toCreate: 18,
  pets: 2,
  edited: 1,
  kept: [{ petId: "sky", petName: "Sky", ownerName: "Ana Mora" }],
  unplaced: [],
  skipped: [],
};
const REPORT = {
  years: [2027],
  deleted: 20,
  created: 18,
  kept: PREVIEW.kept,
  unplaced: [],
  waitlisted: [],
  skipped: [],
  failed: [],
};

beforeEach(() => {
  previewAgenda.mockReset();
  runAgenda.mockReset();
  previewAgenda.mockResolvedValue(PREVIEW);
});

describe("useRescheduleAgenda (2026-12-21)", () => {
  it("does not compute the preview until it is opened", async () => {
    const { result } = renderHook(() => useRescheduleAgenda(), { wrapper: createWrapper() });
    expect(previewAgenda).not.toHaveBeenCalled();
    act(() => result.current.start());
    await waitFor(() => expect(result.current.preview).toEqual(PREVIEW));
    expect(runAgenda).not.toHaveBeenCalled();
  });

  it("runs only on confirm, and exposes the report", async () => {
    runAgenda.mockResolvedValue(REPORT);
    const { result } = renderHook(() => useRescheduleAgenda(), { wrapper: createWrapper() });
    act(() => result.current.start());
    await waitFor(() => expect(result.current.preview).not.toBeNull());
    act(() => result.current.confirm());
    await waitFor(() => expect(result.current.report).toEqual(REPORT));
    expect(runAgenda).toHaveBeenCalledTimes(1);
  });

  it("shows the server's message when the agenda changed since the preview (409)", async () => {
    runAgenda.mockRejectedValue(
      new ApiError(409, ["La agenda cambió mientras tanto; no se tocó nada."]),
    );
    const { result } = renderHook(() => useRescheduleAgenda(), { wrapper: createWrapper() });
    act(() => result.current.start());
    await waitFor(() => expect(result.current.preview).not.toBeNull());
    act(() => result.current.confirm());
    await waitFor(() => expect(result.current.runError).toContain("La agenda cambió"));
  });
});
