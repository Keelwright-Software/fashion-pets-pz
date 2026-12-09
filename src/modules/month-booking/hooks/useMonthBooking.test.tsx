import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";

import { useMonthBooking } from "./useMonthBooking";

const month = vi.fn();
const book = vi.fn();

vi.mock("@/modules/shared/lib/month-booking-api", () => ({
  monthBookingApi: {
    month: (...args: unknown[]) => month(...args),
    book: (...args: unknown[]) => book(...args),
  },
}));
vi.mock("@/modules/shared/lib/shop-config-api", () => ({
  shopConfigApi: {
    get: () =>
      Promise.resolve({ openWeekdays: ["tuesday", "wednesday", "thursday", "friday", "saturday"] }),
  },
}));
vi.mock("@/modules/shared/lib/services-api", () => ({
  servicesApi: { list: () => Promise.resolve([]) },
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

const PET = (petId: string, dueThisMonth: boolean) => ({
  petId,
  petName: petId,
  ownerName: "Ana",
  size: "medium",
  fixedVisitDay: "saturday" as const,
  avgServiceDurationMinutes: 60,
  dueDate: dueThisMonth ? "2099-01-10" : null,
  dueThisMonth,
  scheduledDates: [],
});

beforeEach(() => {
  month.mockReset();
  book.mockReset();
  month.mockResolvedValue({
    month: "2099-01",
    start: "2099-01-01",
    end: "2099-01-31",
    pets: [PET("rex", true), PET("luna", false)],
  });
});

describe("useMonthBooking", () => {
  it("lists only the pets that are due", async () => {
    const { result } = renderHook(() => useMonthBooking(), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.pets.map((p) => p.petId)).toEqual(["rex"]);
    expect(result.current.addable).toEqual([]);
  });

  it("the search filters the list and offers matching pets that are not in it", async () => {
    month.mockResolvedValue({
      month: "2099-01",
      start: "2099-01-01",
      end: "2099-01-31",
      pets: [
        { ...PET("rex", true), petName: "Rex", ownerName: "Ana" },
        { ...PET("bruno", true), petName: "Bruno", ownerName: "Raúl" },
        { ...PET("canela", false), petName: "Canela", ownerName: "Laura" },
      ],
    });
    const { result } = renderHook(() => useMonthBooking(), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.loading).toBe(false));
    act(() => result.current.setSearch("r"));
    expect(result.current.pets.map((p) => p.petId)).toEqual(["rex", "bruno"]);
    expect(result.current.addable).toEqual([]); // una letra: solo filtra
    act(() => result.current.setSearch("cane"));
    expect(result.current.pets).toEqual([]);
    expect(result.current.addable.map((p) => p.petId)).toEqual(["canela"]);
    act(() => result.current.setSearch("RAUL"));
    expect(result.current.pets.map((p) => p.petId)).toEqual(["bruno"]);
  });

  it("an added pet joins the list with a date to fill and stays after removing it", async () => {
    const { result } = renderHook(() => useMonthBooking(), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.loading).toBe(false));
    act(() => result.current.setSearch("lu"));
    const luna = result.current.addable[0];
    act(() => result.current.addPet(luna));
    expect(result.current.search).toBe("");
    expect(result.current.pets.map((p) => p.petId)).toEqual(["luna", "rex"]); // arriba
    const [entry] = result.current.entriesFor("luna");
    act(() => result.current.removeEntry(entry.key));
    expect(result.current.pets.map((p) => p.petId)).toEqual(["luna", "rex"]);
    act(() => result.current.changeMonth(1));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.pets.map((p) => p.petId)).toEqual(["rex"]);
  });

  it("warns live about closed days and dates off the fixed day", async () => {
    const { result } = renderHook(() => useMonthBooking(), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.loading).toBe(false));
    const rex = result.current.pets[0];
    act(() => result.current.addEntry(rex));
    const key = result.current.entriesFor("rex")[0].key;
    act(() => result.current.updateEntry(key, { date: "2099-01-05" })); // lunes, cerrado
    await waitFor(() =>
      expect(result.current.warningFor(result.current.entriesFor("rex")[0], rex)).toMatch(
        /no atiende/,
      ),
    );
    act(() => result.current.updateEntry(key, { date: "2099-01-06" })); // martes
    expect(result.current.warningFor(result.current.entriesFor("rex")[0], rex)).toBe(
      "No es su día fijo (sábado).",
    );
  });

  it("books the dated entries and keeps the failed ones marked with their reason", async () => {
    book.mockResolvedValue({
      created: 1,
      failed: 1,
      results: [
        {
          petId: "rex",
          date: "2099-01-10",
          serviceId: null,
          status: "created",
          appointmentId: "a",
          startTime: "08:00",
        },
        {
          petId: "rex",
          date: "2099-01-17",
          serviceId: null,
          status: "failed",
          reason: "Cupo lleno.",
        },
      ],
    });
    const { result } = renderHook(() => useMonthBooking(), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.loading).toBe(false));
    const rex = result.current.pets[0];
    act(() => {
      result.current.addEntry(rex);
      result.current.addEntry(rex);
    });
    const [first, second] = result.current.entriesFor("rex");
    act(() => {
      result.current.updateEntry(first.key, { date: "2099-01-10" });
      result.current.updateEntry(second.key, { date: "2099-01-17" });
    });
    expect(result.current.readyCount).toBe(2);
    act(() => result.current.submit());
    await waitFor(() => expect(result.current.outcome).toEqual({ created: 1, failed: 1 }));
    expect(book.mock.calls[0][0]).toEqual([
      { petId: "rex", date: "2099-01-10", serviceId: null },
      { petId: "rex", date: "2099-01-17", serviceId: null },
    ]);
    expect(result.current.entriesFor("rex")).toEqual([
      { ...second, date: "2099-01-17", error: "Cupo lleno." },
    ]);
  });
});
