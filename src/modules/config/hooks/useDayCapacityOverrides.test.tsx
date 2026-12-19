import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";

import { useDayCapacityOverrides } from "./useDayCapacityOverrides";

const api = { list: vi.fn(), create: vi.fn(), update: vi.fn(), remove: vi.fn() };

vi.mock("@/modules/shared/lib/day-capacity-api", () => ({
  dayCapacityApi: {
    list: () => api.list(),
    create: (...args: unknown[]) => api.create(...args),
    update: (...args: unknown[]) => api.update(...args),
    remove: (...args: unknown[]) => api.remove(...args),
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

const EVE = { id: "c1", date: "2027-12-24", maxPets: 5, label: "Nochebuena", scheduledCount: 3 };

async function fillAndSubmit(
  result: { current: ReturnType<typeof useDayCapacityOverrides> },
  values: { date?: string; maxPets: string; label?: string },
) {
  // `register`/`control` no se pueden usar sin un form real: se llena por reset.
  await act(async () => {
    if (values.date !== undefined) {
      result.current.control._formValues.date = values.date;
    }
    result.current.control._formValues.maxPets = values.maxPets;
    result.current.control._formValues.label = values.label ?? "";
    await result.current.handleSubmit();
  });
}

describe("useDayCapacityOverrides (cupo del día por fecha)", () => {
  beforeEach(() => {
    for (const fn of Object.values(api)) fn.mockReset();
    api.list.mockResolvedValue([EVE]);
  });

  it("lists the date caps", async () => {
    const { result } = renderHook(() => useDayCapacityOverrides(), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.overrides).toEqual([EVE]));
  });

  it("adds a date cap with its label", async () => {
    api.create.mockResolvedValue({ ...EVE, scheduledCount: 2 });
    const { result } = renderHook(() => useDayCapacityOverrides(), { wrapper: createWrapper() });
    await fillAndSubmit(result, { date: "2027-12-24", maxPets: "5", label: " Nochebuena " });
    expect(api.create).toHaveBeenCalledWith({
      date: "2027-12-24",
      maxPets: 5,
      label: "Nochebuena",
    });
    expect(result.current.overCap).toBeNull();
  });

  it("warns when the day already has more appointments than the new cap (nothing moves)", async () => {
    api.create.mockResolvedValue({ ...EVE, scheduledCount: 8 });
    const { result } = renderHook(() => useDayCapacityOverrides(), { wrapper: createWrapper() });
    await fillAndSubmit(result, { date: "2027-12-24", maxPets: "5" });
    await waitFor(() => expect(result.current.overCap?.scheduledCount).toBe(8));
  });

  it("edits the number and label of an existing date, never its date", async () => {
    api.update.mockResolvedValue({ ...EVE, maxPets: 4, label: null });
    const { result } = renderHook(() => useDayCapacityOverrides(), { wrapper: createWrapper() });
    act(() => result.current.startEdit(EVE));
    await fillAndSubmit(result, { maxPets: "4", label: "" });
    expect(api.update).toHaveBeenCalledWith("c1", { maxPets: 4, label: null });
    expect(result.current.editing).toBeNull();
  });

  it("removes a date cap after confirming", async () => {
    api.remove.mockResolvedValue(undefined);
    const { result } = renderHook(() => useDayCapacityOverrides(), { wrapper: createWrapper() });
    act(() => result.current.requestDelete(EVE));
    await act(async () => {
      result.current.confirmDelete();
    });
    await waitFor(() => expect(api.remove).toHaveBeenCalledWith("c1"));
    expect(result.current.toDelete).toBeNull();
  });

  it("shows the API's message when saving fails (e.g. the date already has a cap)", async () => {
    api.create.mockRejectedValue(new Error("Esa fecha ya tiene un cupo especial."));
    const { result } = renderHook(() => useDayCapacityOverrides(), { wrapper: createWrapper() });
    await fillAndSubmit(result, { date: "2027-12-24", maxPets: "5" });
    await waitFor(() => expect(result.current.error).toBeTruthy());
  });
});
