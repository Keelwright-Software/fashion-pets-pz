import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";

import { useDeleteOwner } from "./useDeleteOwner";

const remove = vi.fn();
const push = vi.fn();
vi.mock("@/modules/shared/lib/owners-api", () => ({
  ownersApi: { remove: (...args: unknown[]) => remove(...args) },
}));
vi.mock("@/modules/shared/lib/supabase-client", () => ({
  supabase: { auth: { getSession: vi.fn() } },
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

function setup() {
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  const invalidate = vi.spyOn(client, "invalidateQueries");
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return { ...renderHook(() => useDeleteOwner("owner-1"), { wrapper }), invalidate };
}

beforeEach(() => {
  remove.mockReset();
  push.mockReset();
});
afterEach(cleanup);

describe("useDeleteOwner", () => {
  it("asks for confirmation before deleting anything", () => {
    const { result } = setup();
    act(() => result.current.ask());
    expect(result.current.asking).toBe(true);
    act(() => result.current.cancel());
    expect(result.current.asking).toBe(false);
    expect(remove).not.toHaveBeenCalled();
  });

  it("deletes on confirm, goes back to the owners list and refreshes the data", async () => {
    remove.mockResolvedValue(undefined);
    const { result, invalidate } = setup();
    act(() => result.current.ask());
    act(() => result.current.confirm());

    await waitFor(() => expect(push).toHaveBeenCalledWith("/owners"));
    expect(remove).toHaveBeenCalledWith("owner-1");
    const keys = invalidate.mock.calls.map(([filters]) => filters?.queryKey?.[0]);
    expect(keys).toEqual(
      expect.arrayContaining(["owners", "pets", "appointments", "waiting-list"]),
    );
    expect(result.current.error).toBeNull();
  });

  it("shows the API message and stays on the page when the delete fails", async () => {
    const { ApiError } = await import("@/modules/shared/lib/api-client");
    remove.mockRejectedValue(new ApiError(404, ["Owner no encontrado"]));
    const { result } = setup();
    act(() => result.current.ask());
    act(() => result.current.confirm());

    await waitFor(() => expect(result.current.error).not.toBeNull());
    expect(result.current.asking).toBe(false);
    expect(push).not.toHaveBeenCalled();
  });
});
