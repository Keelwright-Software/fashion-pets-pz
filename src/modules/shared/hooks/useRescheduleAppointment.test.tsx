import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "../lib/api-client";
import type { Appointment } from "../types";
import { useRescheduleAppointment } from "./useRescheduleAppointment";

const update = vi.fn();
vi.mock("../lib/appointments-api", () => ({
  appointmentsApi: { update: (...args: unknown[]) => update(...args) },
}));
vi.mock("../lib/supabase-client", () => ({
  supabase: { auth: { getSession: () => Promise.resolve({ data: { session: null } }) } },
}));

const OSO: Appointment = {
  id: "a1",
  petId: "oso",
  date: "2027-01-14",
  startTime: "09:00",
  durationMinutes: 90,
  serviceType: "full_groom",
  serviceId: null,
  status: "scheduled",
  source: "auto_scheduled",
  flaggedReason: null,
};

function setup() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  client.setQueryData(["appointments", "2027-01-11", "2027-01-17"], [OSO]);
  // El detalle abierto de una cita vive bajo la misma clave, pero es un objeto.
  client.setQueryData(["appointments", "a1"], OSO);
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return renderHook(() => useRescheduleAppointment(), { wrapper });
}

const MOVE = { id: "a1", input: { date: "2027-01-11", startTime: "09:00" }, petName: "Oso" };

beforeEach(() => update.mockReset().mockResolvedValue({ ...OSO, date: "2027-01-11" }));
afterEach(() => cleanup());

describe("useRescheduleAppointment", () => {
  it("moves even with an appointment's detail in the cache", async () => {
    const { result } = setup();
    act(() => result.current.reschedule([MOVE]));
    await waitFor(() => expect(update).toHaveBeenCalledWith("a1", MOVE.input));
    await waitFor(() => expect(result.current.submitting).toBe(false));
    expect(result.current.error).toBeNull();
  });

  it("a full day asks first; confirming moves it over the cap", async () => {
    update.mockRejectedValueOnce(
      new ApiError(409, ["Ese día ya tiene el máximo de 6 mascotas."], "DAY_FULL"),
    );
    const { result } = setup();
    act(() => result.current.reschedule([MOVE]));
    await waitFor(() => expect(result.current.dayFull).toMatch(/máximo de 6/));
    expect(result.current.error).toBeNull();
    act(() => result.current.confirmDayFull());
    await waitFor(() => expect(update).toHaveBeenCalledTimes(2));
    expect(update.mock.calls[1]).toEqual(["a1", { ...MOVE.input, allowOverCapacity: true }]);
  });
});
