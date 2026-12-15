import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { ApiError } from "../lib/api-client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";

import { FULL_GROOM, useAppointmentForm } from "./useAppointmentForm";
import type { Appointment, Pet, Service } from "../types";

const LUNA: Pet = {
  id: "pet-luna",
  ownerId: "o1",
  name: "Luna",
  breed: "Poodle",
  size: "medium",
  isAggressive: false,
  groomingFrequency: { every: 1, unit: "month" },
  needsPickup: false,
  locationAddress: null,
  lat: null,
  lng: null,
  avgServiceDuration: 90,
};
const BATH: Service = {
  id: "svc-bath",
  name: "Baño",
  durationSmallMinutes: 30,
  durationMediumMinutes: 45,
  durationExtraLargeMinutes: 60,
  maxPetsPerDay: 4,
  active: true,
};
const OLD: Service = { ...BATH, id: "svc-old", name: "Deslanado", active: false };

const create = vi.fn();

vi.mock("./usePetOptions", () => ({
  usePetOptions: () => ({
    pets: [LUNA],
    ownersById: new Map(),
    petOptions: [{ id: LUNA.id, label: "Luna" }],
    loading: false,
    error: false,
  }),
}));
vi.mock("../lib/services-api", () => ({
  servicesApi: { list: () => Promise.resolve([BATH, OLD]) },
}));
vi.mock("../lib/shop-config-api", () => ({
  shopConfigApi: {
    get: () =>
      Promise.resolve({
        maxFullGroomPerDay: 8,
        openTime: "08:00",
        closeTime: "18:00",
        openWeekdays: ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday"],
      }),
  },
}));
const update = vi.fn();
const listByRange = vi.fn();
vi.mock("../lib/appointments-api", () => ({
  appointmentsApi: {
    create: (...args: unknown[]) => create(...args),
    update: (...args: unknown[]) => update(...args),
    listByRange: (...args: unknown[]) => listByRange(...args),
  },
}));
const listGroups = vi.fn();
vi.mock("../lib/pet-groups-api", () => ({
  petGroupsApi: { list: () => listGroups() },
}));
const approve = vi.fn();
vi.mock("../lib/waiting-list-api", () => ({
  waitingListApi: { approve: (...args: unknown[]) => approve(...args) },
}));

vi.mock("../lib/supabase-client", () => ({
  supabase: { auth: { getSession: () => Promise.resolve({ data: { session: null } }) } },
}));

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

async function renderForm(appointment: Appointment | null = null) {
  const hook = renderHook(() => useAppointmentForm({ appointment, onClose: vi.fn() }), { wrapper });
  await waitFor(() => expect(hook.result.current.serviceOptions.length).toBeGreaterThan(1));
  return hook;
}

beforeEach(() => {
  create.mockReset();
  create.mockResolvedValue({ id: "new" });
  update.mockReset().mockResolvedValue({ id: "a1" });
  listByRange.mockReset().mockResolvedValue([]);
  listGroups.mockReset().mockResolvedValue([]);
});
afterEach(() => cleanup());

describe("useAppointmentForm — servicio (Épica 8)", () => {
  it("offers full groom plus the active catalog services", async () => {
    const { result } = await renderForm();
    expect(result.current.serviceOptions.map((o) => o.label)).toEqual([
      "Grooming completo",
      "Baño",
    ]);
  });

  it("suggests the catalog duration for the pet's size, and sends the service id", async () => {
    const { result } = await renderForm();

    act(() => result.current.handlePetChange(LUNA.id));
    act(() => result.current.handleServiceChange(BATH.id));
    act(() => {
      result.current.register("date").onChange({ target: { value: "2026-12-10", name: "date" } });
      result.current
        .register("startTime")
        .onChange({ target: { value: "09:00", name: "startTime" } });
    });
    await act(async () => {
      await result.current.handleSubmit({ preventDefault: vi.fn() } as unknown as React.FormEvent);
    });

    await waitFor(() => expect(create).toHaveBeenCalled());
    expect(create.mock.calls[0]?.[0]).toMatchObject({
      durationMinutes: 45,
      serviceType: "quick_service",
      serviceId: BATH.id,
    });
  });

  it("uses the pet's own duration for a full groom", async () => {
    const { result } = await renderForm();

    act(() => result.current.handleServiceChange(BATH.id));
    act(() => result.current.handlePetChange(LUNA.id));
    act(() => result.current.handleServiceChange(FULL_GROOM));
    act(() => {
      result.current.register("date").onChange({ target: { value: "2026-12-10", name: "date" } });
      result.current
        .register("startTime")
        .onChange({ target: { value: "09:00", name: "startTime" } });
    });
    await act(async () => {
      await result.current.handleSubmit({ preventDefault: vi.fn() } as unknown as React.FormEvent);
    });

    await waitFor(() => expect(create).toHaveBeenCalled());
    expect(create.mock.calls[0]?.[0]).toMatchObject({
      durationMinutes: 90,
      serviceType: "full_groom",
      serviceId: null,
    });
  });

  it("keeps showing a deactivated service the appointment already had", async () => {
    const appt: Appointment = {
      id: "a1",
      petId: LUNA.id,
      date: "2026-12-10",
      startTime: "09:00",
      durationMinutes: 40,
      serviceType: "quick_service",
      serviceId: OLD.id,
      status: "scheduled",
      source: "manual",
      flaggedReason: null,
    };
    const { result } = await renderForm(appt);

    expect(result.current.service).toBe(OLD.id);
    expect(result.current.serviceOptions.map((o) => o.label)).toContain("Deslanado (desactivado)");
  });

  it("blocks a Sunday with the shop's message (2026-12-13 es domingo)", async () => {
    const { result } = await renderForm();

    act(() => {
      result.current.register("date").onChange({ target: { value: "2026-12-13", name: "date" } });
    });

    await waitFor(() =>
      expect(result.current.closedDayError).toBe(
        "La tienda no atiende los domingos. Elegí otro día.",
      ),
    );
  });

  it("from the waiting list: preloads the pet, offers only full groom and approves the entry", async () => {
    approve.mockResolvedValue({ appointment: { id: "new" }, staleReason: null });
    const hook = renderHook(
      () => useAppointmentForm({ presetPetId: LUNA.id, waitingEntryId: "wl-1", onClose: vi.fn() }),
      { wrapper },
    );
    const { result } = hook;

    await waitFor(() => expect(result.current.fromWaitingList).toBe(true));
    expect(result.current.serviceOptions.map((o) => o.label)).toEqual(["Grooming completo"]);
    act(() => {
      result.current.register("date").onChange({ target: { value: "2026-12-10", name: "date" } });
      result.current
        .register("startTime")
        .onChange({ target: { value: "09:00", name: "startTime" } });
    });
    await act(async () => {
      await result.current.handleSubmit({ preventDefault: vi.fn() } as unknown as React.FormEvent);
    });

    await waitFor(() => expect(approve).toHaveBeenCalled());
    expect(approve.mock.calls[0]).toEqual([
      "wl-1",
      { date: "2026-12-10", startTime: "09:00", durationMinutes: 90 },
    ]);
    expect(create).not.toHaveBeenCalled();
  });
});

describe("useAppointmentForm — mascotas que van juntas", () => {
  const LUNA_APPT: Appointment = {
    id: "a1",
    petId: LUNA.id,
    date: "2026-12-10",
    startTime: "09:00",
    durationMinutes: 60,
    serviceType: "full_groom",
    serviceId: null,
    status: "scheduled",
    source: "auto_scheduled",
    flaggedReason: null,
  };
  const CHOCO_APPT: Appointment = {
    ...LUNA_APPT,
    id: "a2",
    petId: "pet-choco",
    startTime: "10:00",
  };
  const member = (petId: string, name: string) => ({
    petId,
    name,
    size: "small",
    ownerId: "o",
    ownerName: "Dueño",
    groomingEvery: 1,
    groomingUnit: "month",
    avgServiceDurationMinutes: 60,
  });

  async function moveLunaTo(date: string, startTime: string) {
    const hook = await renderForm(LUNA_APPT);
    await waitFor(() => expect(listByRange).toHaveBeenCalled());
    act(() => {
      hook.result.current.register("date").onChange({ target: { value: date, name: "date" } });
      hook.result.current
        .register("startTime")
        .onChange({ target: { value: startTime, name: "startTime" } });
    });
    await waitFor(() => expect(hook.result.current.companionNames).toBe("Choco"));
    return hook;
  }

  beforeEach(() => {
    listGroups.mockResolvedValue([
      { id: "g1", members: [member(LUNA.id, "Luna"), member("pet-choco", "Choco")] },
    ]);
    listByRange.mockResolvedValue([LUNA_APPT, CHOCO_APPT]);
  });

  it("offers to move the partner too and keeps it right after", async () => {
    const { result } = await moveLunaTo("2026-12-11", "13:00");
    await act(async () => {
      await result.current.handleSubmit({ preventDefault: vi.fn() } as unknown as React.FormEvent);
    });
    await waitFor(() => expect(update).toHaveBeenCalledTimes(2));
    expect(update.mock.calls[1]).toEqual(["a2", { date: "2026-12-11", startTime: "14:00" }]);
  });

  it("moves only this one when the box is unchecked", async () => {
    const { result } = await moveLunaTo("2026-12-11", "13:00");
    act(() => result.current.setMoveCompanions(false));
    await act(async () => {
      await result.current.handleSubmit({ preventDefault: vi.fn() } as unknown as React.FormEvent);
    });
    await waitFor(() => expect(update).toHaveBeenCalledTimes(1));
  });

  it("a full day asks first, and confirming moves both over the cap", async () => {
    const full = new ApiError(
      409,
      ['Ese día ya tiene el máximo de 10 mascotas para "Grooming completo".'],
      "DAY_FULL",
    );
    update.mockRejectedValueOnce(full);
    const { result } = await moveLunaTo("2026-12-11", "13:00");
    await act(async () => {
      await result.current.handleSubmit({ preventDefault: vi.fn() } as unknown as React.FormEvent);
    });
    await waitFor(() => expect(result.current.dayFull).toMatch(/máximo de 10 mascotas/));
    expect(result.current.error).toBeNull();
    act(() => result.current.confirmDayFull());
    await waitFor(() => expect(update).toHaveBeenCalledTimes(3));
    expect(update.mock.calls[1]).toEqual([
      "a1",
      expect.objectContaining({ date: "2026-12-11", allowOverCapacity: true }),
    ]);
    expect(update.mock.calls[2]).toEqual([
      "a2",
      { date: "2026-12-11", startTime: "14:00", allowOverCapacity: true },
    ]);
  });

  it("cancelling the full-day warning saves nothing", async () => {
    update.mockRejectedValueOnce(new ApiError(409, ["Ese día ya tiene el máximo."], "DAY_FULL"));
    const { result } = await moveLunaTo("2026-12-11", "13:00");
    await act(async () => {
      await result.current.handleSubmit({ preventDefault: vi.fn() } as unknown as React.FormEvent);
    });
    await waitFor(() => expect(result.current.dayFull).not.toBeNull());
    act(() => result.current.cancelDayFull());
    expect(result.current.dayFull).toBeNull();
    expect(update).toHaveBeenCalledTimes(1);
  });

  it("other rule violations are still errors, not a full-day warning", async () => {
    update.mockRejectedValueOnce(new ApiError(409, ["Fuera del horario."]));
    const { result } = await moveLunaTo("2026-12-11", "13:00");
    await act(async () => {
      await result.current.handleSubmit({ preventDefault: vi.fn() } as unknown as React.FormEvent);
    });
    await waitFor(() => expect(result.current.error).toBe("Fuera del horario."));
    expect(result.current.dayFull).toBeNull();
  });

  it("says which one did not move when the partner is rejected", async () => {
    update.mockResolvedValueOnce({ id: "a1" }).mockRejectedValueOnce(new Error("lleno"));
    const { result } = await moveLunaTo("2026-12-11", "13:00");
    await act(async () => {
      await result.current.handleSubmit({ preventDefault: vi.fn() } as unknown as React.FormEvent);
    });
    await waitFor(() =>
      expect(result.current.error).toMatch(/Se movió la cita de Luna, pero no la de Choco/),
    );
  });
});
