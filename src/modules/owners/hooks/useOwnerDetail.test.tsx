import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";

import { useOwnerDetail } from "./useOwnerDetail";

const getOwner = vi.fn();
const listPets = vi.fn();
const listAppointmentsByRange = vi.fn();

vi.mock("@/modules/shared/lib/owners-api", () => ({
  ownersApi: { get: (...args: unknown[]) => getOwner(...args) },
}));

vi.mock("@/modules/shared/lib/pets-api", () => ({
  petsApi: { list: (...args: unknown[]) => listPets(...args) },
}));

vi.mock("@/modules/shared/lib/appointments-api", () => ({
  appointmentsApi: { listByRange: (...args: unknown[]) => listAppointmentsByRange(...args) },
}));

vi.mock("@/modules/shared/lib/supabase-client", () => ({
  supabase: { auth: { getSession: () => Promise.resolve({ data: { session: null } }) } },
}));

function createWrapper() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  };
}

const OWNER = {
  id: "real-owner-uuid",
  name: "María Fernández",
  phone: "+506 8888-0303",
  address: null,
  lat: null,
  lng: null,
  fixedVisitDay: null,
};

beforeEach(() => {
  getOwner.mockReset();
  listPets.mockReset();
  listAppointmentsByRange.mockReset();
  listAppointmentsByRange.mockResolvedValue([]);
});

describe("useOwnerDetail", () => {
  it("loads the owner and that owner's pets by ownerId", async () => {
    getOwner.mockResolvedValue(OWNER);
    listPets.mockResolvedValue({ data: [{ id: "p1", name: "Rex" }], total: 1, page: 1, limit: 1 });

    const { result } = renderHook(() => useOwnerDetail(OWNER.id), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(getOwner).toHaveBeenCalledWith(OWNER.id);
    expect(listPets).toHaveBeenCalledWith({ ownerId: OWNER.id });
    expect(result.current.owner?.name).toBe("María Fernández");
    expect(result.current.pets.map((p) => p.name)).toEqual(["Rex"]);
  });

  it("asks for appointments up to the end of next year, so December shows up", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 11, 9));
    try {
      getOwner.mockResolvedValue(OWNER);
      listPets.mockResolvedValue({ data: [], total: 0, page: 1, limit: 1 });
      renderHook(() => useOwnerDetail(OWNER.id), { wrapper: createWrapper() });
      await waitFor(() =>
        expect(listAppointmentsByRange).toHaveBeenCalledWith("2026-12-09", "2027-12-31"),
      );
    } finally {
      vi.useRealTimers();
    }
  });

  it("has no upcoming appointments and explains it on WhatsApp when none come back from the API", async () => {
    getOwner.mockResolvedValue(OWNER);
    listPets.mockResolvedValue({ data: [], total: 0, page: 1, limit: 20 });

    const { result } = renderHook(() => useOwnerDetail(OWNER.id), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.upcoming).toEqual([]);
    expect(result.current.whatsApp).toEqual({
      ok: false,
      error: "Este dueño no tiene próximas citas.",
    });
  });

  it("resolves upcoming appointments against the owner's own pets, sorted by date/time", async () => {
    getOwner.mockResolvedValue(OWNER);
    const rex = { id: "p1", name: "Rex" };
    const milo = { id: "p2", name: "Milo" };
    listPets.mockResolvedValue({ data: [rex, milo], total: 2, page: 1, limit: 20 });
    listAppointmentsByRange.mockResolvedValue([
      { id: "a2", petId: "p2", date: "2026-03-11", startTime: "09:00", status: "scheduled" },
      { id: "a1", petId: "p1", date: "2026-03-10", startTime: "10:00", status: "scheduled" },
      { id: "a3", petId: "p1", date: "2026-03-05", startTime: "10:00", status: "cancelled" },
    ]);

    const { result } = renderHook(() => useOwnerDetail(OWNER.id), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.upcoming.map((a) => a.id)).toEqual(["a1", "a2"]);
    const whatsApp = result.current.whatsApp;
    expect(whatsApp?.ok && whatsApp.messages[0].url).toContain("https://wa.me/50688880303");
  });

  it("marks notFound on a 404 without leaving loading stuck", async () => {
    const { ApiError } = await import("@/modules/shared/lib/api-client");
    getOwner.mockRejectedValue(new ApiError(404, ["Owner x not found"]));
    listPets.mockResolvedValue({ data: [], total: 0, page: 1, limit: 20 });

    const { result } = renderHook(() => useOwnerDetail("missing"), { wrapper: createWrapper() });

    await waitFor(() => expect(result.current.notFound).toBe(true));
    expect(result.current.owner).toBeNull();
  });

  it("opens and closes the appointment modal", async () => {
    getOwner.mockResolvedValue(OWNER);
    listPets.mockResolvedValue({ data: [], total: 0, page: 1, limit: 20 });
    const { result } = renderHook(() => useOwnerDetail(OWNER.id), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.loading).toBe(false));

    act(() => result.current.openAppointment("a1"));
    expect(result.current.openAppointmentId).toBe("a1");

    act(() => result.current.closeAppointment());
    expect(result.current.openAppointmentId).toBeNull();
  });
});
