import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import type { UseFormSetValue } from "react-hook-form";

import { usePetForm } from "./usePetForm";
import type { PetFormValues } from "@/modules/shared/lib/pet-schema";
import type { Pet } from "@/modules/shared/types";

const create = vi.fn();
const update = vi.fn();

vi.mock("@/modules/shared/lib/pets-api", () => ({
  petsApi: {
    create: (...args: unknown[]) => create(...args),
    update: (...args: unknown[]) => update(...args),
  },
}));

const QUICK = {
  id: "svc-quick",
  name: "Servicio rápido",
  durationSmallMinutes: 20,
  durationMediumMinutes: 30,
  durationExtraLargeMinutes: 45,
  maxPetsPerDay: 4,
  active: true,
};

vi.mock("@/modules/shared/lib/services-api", () => ({
  servicesApi: { list: () => Promise.resolve([QUICK]) },
}));

const listAppointments = vi.fn();
const cancelAppointment = vi.fn();

vi.mock("@/modules/shared/lib/appointments-api", () => ({
  appointmentsApi: {
    list: (...args: unknown[]) => listAppointments(...args),
    cancel: (...args: unknown[]) => cancelAppointment(...args),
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

const REX: Pet = {
  id: "p1",
  ownerId: "o1",
  name: "Rex",
  breed: "Labrador",
  size: "medium",
  isAggressive: false,
  groomingFrequency: null,
  needsPickup: false,
  locationAddress: null,
  lat: null,
  lng: null,
  avgServiceDuration: null,
};

function fakeSubmitEvent() {
  return { preventDefault: vi.fn() } as unknown as React.FormEvent;
}

function fillRequiredFields(setValue: UseFormSetValue<PetFormValues>) {
  setValue("name", "Luna");
  setValue("breed", "Poodle");
  setValue("size", "small");
}

beforeEach(() => {
  create.mockReset();
  update.mockReset();
  listAppointments.mockReset();
  cancelAppointment.mockReset();
  listAppointments.mockResolvedValue([]);
});

afterEach(() => {
  cleanup();
});

describe("usePetForm", () => {
  it("creates a new pet with the entered data", async () => {
    create.mockResolvedValue({ ...REX, id: "new" });
    const onSaved = vi.fn();
    const onClose = vi.fn();
    const { result } = renderHook(
      () => usePetForm({ ownerId: "o1", existingPets: [], onSaved, onClose }),
      { wrapper: createWrapper() },
    );

    act(() => fillRequiredFields(result.current.setValue));
    await act(async () => {
      await result.current.handleSubmit(fakeSubmitEvent());
    });

    await waitFor(() => expect(create).toHaveBeenCalled());
    expect(create.mock.calls[0][0]).toMatchObject({ name: "Luna", breed: "Poodle", size: "small" });
    expect(onSaved).toHaveBeenCalled();
    expect(onClose).toHaveBeenCalled();
  });

  it("saves a pet that only goes to Servicio rápido, every 2 weeks", async () => {
    create.mockResolvedValue({ ...REX, id: "new" });
    const { result } = renderHook(
      () => usePetForm({ ownerId: "o1", existingPets: [], onClose: vi.fn() }),
      { wrapper: createWrapper() },
    );
    await waitFor(() => expect(result.current.activeServices).toHaveLength(1));

    act(() => {
      fillRequiredFields(result.current.setValue);
      result.current.setValue(`serviceFreq.${QUICK.id}.every`, "2");
      result.current.setValue(`serviceFreq.${QUICK.id}.unit`, "week");
    });
    // Sin Grooming completo pero con un servicio: no está incompleta.
    expect(result.current.incomplete).toBe(false);
    await act(async () => {
      await result.current.handleSubmit(fakeSubmitEvent());
    });

    await waitFor(() => expect(create).toHaveBeenCalled());
    expect(create.mock.calls[0][0]).toMatchObject({
      groomingFrequency: null,
      serviceFrequencies: [{ serviceId: QUICK.id, frequency: { every: 2, unit: "week" } }],
    });
  });

  it("keeps the services it already had when editing something else", async () => {
    update.mockResolvedValue(REX);
    const pet = {
      ...REX,
      serviceFrequencies: [
        { serviceId: QUICK.id, frequency: { every: 1, unit: "month" as const } },
      ],
    };
    const { result } = renderHook(
      () => usePetForm({ pet, ownerId: "o1", existingPets: [], onClose: vi.fn() }),
      { wrapper: createWrapper() },
    );
    act(() => result.current.setValue("name", "Rex II"));
    await act(async () => {
      await result.current.handleSubmit(fakeSubmitEvent());
    });
    await waitFor(() => expect(update).toHaveBeenCalled());
    expect(update.mock.calls[0][1].serviceFrequencies).toEqual(pet.serviceFrequencies);
  });

  it("blocks submit when breed is missing", async () => {
    const { result } = renderHook(
      () => usePetForm({ ownerId: "o1", existingPets: [], onClose: vi.fn() }),
      { wrapper: createWrapper() },
    );

    act(() => {
      result.current.setValue("name", "Luna");
      result.current.setValue("size", "small");
    });
    await act(async () => {
      await result.current.handleSubmit(fakeSubmitEvent());
    });

    expect(result.current.errors.breed).toBeTruthy();
    expect(create).not.toHaveBeenCalled();
  });

  it("saves a custom frequency typed as number + unit (every 6 weeks)", async () => {
    create.mockResolvedValue({ ...REX, id: "new" });
    const { result } = renderHook(
      () => usePetForm({ ownerId: "o1", existingPets: [], onClose: vi.fn() }),
      { wrapper: createWrapper() },
    );

    act(() => {
      fillRequiredFields(result.current.setValue);
      result.current.setValue("groomingEvery", "6");
      result.current.setValue("groomingUnit", "week");
    });
    expect(result.current.frequency).toEqual({ every: 6, unit: "week" });
    await act(async () => {
      await result.current.handleSubmit(fakeSubmitEvent());
    });

    await waitFor(() => expect(create).toHaveBeenCalled());
    expect(create.mock.calls[0][0].groomingFrequency).toEqual({ every: 6, unit: "week" });
  });

  it("rejects a frequency above one year (13 months)", async () => {
    const { result } = renderHook(
      () => usePetForm({ ownerId: "o1", existingPets: [], onClose: vi.fn() }),
      { wrapper: createWrapper() },
    );

    act(() => {
      fillRequiredFields(result.current.setValue);
      result.current.setFrequency({ every: 13, unit: "month" });
    });
    await act(async () => {
      await result.current.handleSubmit(fakeSubmitEvent());
    });

    expect(result.current.errors.groomingEvery?.message).toBe(
      "Elegí un número entero entre 1 y 12.",
    );
    expect(create).not.toHaveBeenCalled();
  });

  it("an empty unit means no frequency (Sin definir), whatever the number", async () => {
    create.mockResolvedValue({ ...REX, id: "new" });
    const { result } = renderHook(
      () => usePetForm({ ownerId: "o1", existingPets: [], onClose: vi.fn() }),
      { wrapper: createWrapper() },
    );

    act(() => {
      fillRequiredFields(result.current.setValue);
      result.current.setValue("groomingEvery", "3");
    });
    await act(async () => {
      await result.current.handleSubmit(fakeSubmitEvent());
    });

    await waitFor(() => expect(create).toHaveBeenCalled());
    expect(create.mock.calls[0][0].groomingFrequency).toBeNull();
    expect(result.current.incomplete).toBe(true);
  });

  it("does not ask about future appointments when the same frequency is saved again", async () => {
    const monthly = { ...REX, groomingFrequency: { every: 1, unit: "month" as const } };
    update.mockResolvedValue(monthly);
    const { result } = renderHook(
      () => usePetForm({ pet: monthly, ownerId: "o1", existingPets: [monthly], onClose: vi.fn() }),
      { wrapper: createWrapper() },
    );

    await act(async () => {
      await result.current.handleSubmit(fakeSubmitEvent());
    });

    await waitFor(() => expect(update).toHaveBeenCalled());
    expect(listAppointments).not.toHaveBeenCalled();
  });

  it("sends the last visit date so the API records it as a completed appointment", async () => {
    create.mockResolvedValue({ ...REX, id: "new" });
    const { result } = renderHook(
      () => usePetForm({ ownerId: "o1", existingPets: [], onClose: vi.fn() }),
      { wrapper: createWrapper() },
    );

    act(() => {
      fillRequiredFields(result.current.setValue);
      result.current.setValue("lastVisitDate", "2026-11-20");
    });
    await act(async () => {
      await result.current.handleSubmit(fakeSubmitEvent());
    });

    await waitFor(() => expect(create).toHaveBeenCalled());
    expect(create.mock.calls[0][0].lastVisitDate).toBe("2026-11-20");
  });

  it("leaves the last visit out when the field is empty", async () => {
    create.mockResolvedValue({ ...REX, id: "new" });
    const { result } = renderHook(
      () => usePetForm({ ownerId: "o1", existingPets: [], onClose: vi.fn() }),
      { wrapper: createWrapper() },
    );

    act(() => fillRequiredFields(result.current.setValue));
    await act(async () => {
      await result.current.handleSubmit(fakeSubmitEvent());
    });

    await waitFor(() => expect(create).toHaveBeenCalled());
    expect(create.mock.calls[0][0].lastVisitDate).toBeUndefined();
  });

  it("accepts a future last visit and sends it to the API", async () => {
    create.mockResolvedValue({ ...REX, id: "new" });
    const { result } = renderHook(
      () => usePetForm({ ownerId: "o1", existingPets: [], onClose: vi.fn() }),
      { wrapper: createWrapper() },
    );

    act(() => {
      fillRequiredFields(result.current.setValue);
      result.current.setValue("lastVisitDate", "2999-01-01");
    });
    await act(async () => {
      await result.current.handleSubmit(fakeSubmitEvent());
    });

    await waitFor(() => expect(create).toHaveBeenCalled());
    expect(result.current.errors.lastVisitDate).toBeUndefined();
    expect(create.mock.calls[0][0].lastVisitDate).toBe("2999-01-01");
  });

  it("requires confirming the aggressive flag before it's set", () => {
    const { result } = renderHook(
      () => usePetForm({ ownerId: "o1", existingPets: [], onClose: vi.fn() }),
      { wrapper: createWrapper() },
    );

    act(() => result.current.toggleAggressive(true));
    expect(result.current.stage).toBe("aggressive-confirm");
    expect(result.current.isAggressive).toBe(false);

    act(() => result.current.confirmAggressive());
    expect(result.current.stage).toBe("form");
    expect(result.current.isAggressive).toBe(true);
  });

  it("cancelling the aggressive confirmation leaves the flag unset", () => {
    const { result } = renderHook(
      () => usePetForm({ ownerId: "o1", existingPets: [], onClose: vi.fn() }),
      { wrapper: createWrapper() },
    );

    act(() => result.current.toggleAggressive(true));
    act(() => result.current.cancelAggressive());
    expect(result.current.stage).toBe("form");
    expect(result.current.isAggressive).toBe(false);
  });

  it("warns on a duplicate pet name under the same owner, but still allows saving", async () => {
    create.mockResolvedValue({ ...REX, id: "new" });
    const { result } = renderHook(
      () => usePetForm({ ownerId: "o1", existingPets: [REX], onClose: vi.fn() }),
      { wrapper: createWrapper() },
    );

    act(() => {
      result.current.setValue("name", "Rex");
      result.current.setValue("breed", "Otra raza");
      result.current.setValue("size", "small");
    });
    await act(async () => {
      await result.current.handleSubmit(fakeSubmitEvent());
    });

    expect(result.current.stage).toBe("duplicate-name");
    expect(result.current.duplicateName).toBe("Rex");
    expect(create).not.toHaveBeenCalled();

    await act(async () => {
      await result.current.confirmDuplicateName();
    });
    await waitFor(() => expect(create).toHaveBeenCalled());
  });

  it("does not warn about a duplicate name against itself when editing", async () => {
    update.mockResolvedValue(REX);
    const { result } = renderHook(
      () => usePetForm({ pet: REX, ownerId: "o1", existingPets: [REX], onClose: vi.fn() }),
      { wrapper: createWrapper() },
    );

    await act(async () => {
      await result.current.handleSubmit(fakeSubmitEvent());
    });

    await waitFor(() => expect(update).toHaveBeenCalled());
    expect(result.current.stage).toBe("form");
  });

  it("applies a frequency change immediately when there are no future appointments", async () => {
    update.mockResolvedValue({ ...REX, groomingFrequency: { every: 1, unit: "month" } });
    listAppointments.mockResolvedValue([]);
    const { result } = renderHook(
      () => usePetForm({ pet: REX, ownerId: "o1", existingPets: [REX], onClose: vi.fn() }),
      { wrapper: createWrapper() },
    );

    act(() => result.current.setFrequency({ every: 1, unit: "month" }));
    await act(async () => {
      await result.current.handleSubmit(fakeSubmitEvent());
    });

    await waitFor(() => expect(update).toHaveBeenCalled());
    expect(result.current.stage).toBe("form");
  });

  it("asks whether to re-program future appointments on a frequency change", async () => {
    listAppointments.mockResolvedValue([
      { id: "a1", petId: REX.id, status: "scheduled", date: "2999-01-01" },
    ]);
    const { result } = renderHook(
      () => usePetForm({ pet: REX, ownerId: "o1", existingPets: [REX], onClose: vi.fn() }),
      { wrapper: createWrapper() },
    );

    act(() => result.current.setFrequency({ every: 1, unit: "month" }));
    await act(async () => {
      await result.current.handleSubmit(fakeSubmitEvent());
    });

    expect(result.current.stage).toBe("frequency-conflict");
    expect(result.current.futureAppointmentCount).toBe(1);
    expect(update).not.toHaveBeenCalled();
  });

  it("keeping existing appointments saves the frequency without cancelling anything", async () => {
    update.mockResolvedValue({ ...REX, groomingFrequency: { every: 1, unit: "month" } });
    listAppointments.mockResolvedValue([
      { id: "a1", petId: REX.id, status: "scheduled", date: "2999-01-01" },
    ]);
    const { result } = renderHook(
      () => usePetForm({ pet: REX, ownerId: "o1", existingPets: [REX], onClose: vi.fn() }),
      { wrapper: createWrapper() },
    );

    act(() => result.current.setFrequency({ every: 1, unit: "month" }));
    await act(async () => {
      await result.current.handleSubmit(fakeSubmitEvent());
    });

    await act(async () => {
      result.current.keepAppointments();
    });

    await waitFor(() => expect(update).toHaveBeenCalled());
    expect(cancelAppointment).not.toHaveBeenCalled();
  });

  it("'Guardar y re-programar' saves the frequency without cancelling anything and asks to open the preview", async () => {
    const saved = { ...REX, groomingFrequency: { every: 15, unit: "day" } };
    update.mockResolvedValue(saved);
    listAppointments.mockResolvedValue([
      { id: "a1", petId: REX.id, status: "scheduled", date: "2999-01-01" },
    ]);
    const onSaved = vi.fn();
    const { result } = renderHook(
      () => usePetForm({ pet: REX, ownerId: "o1", existingPets: [REX], onSaved, onClose: vi.fn() }),
      { wrapper: createWrapper() },
    );

    act(() => result.current.setFrequency({ every: 15, unit: "day" }));
    await act(async () => {
      await result.current.handleSubmit(fakeSubmitEvent());
    });
    await act(async () => {
      result.current.rescheduleAppointments();
    });

    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(saved, { reschedule: true }));
    expect(cancelAppointment).not.toHaveBeenCalled();
  });

  it("'Solo guardar' saves without asking to re-program", async () => {
    update.mockResolvedValue(REX);
    listAppointments.mockResolvedValue([
      { id: "a1", petId: REX.id, status: "scheduled", date: "2999-01-01" },
    ]);
    const onSaved = vi.fn();
    const { result } = renderHook(
      () => usePetForm({ pet: REX, ownerId: "o1", existingPets: [REX], onSaved, onClose: vi.fn() }),
      { wrapper: createWrapper() },
    );

    act(() => result.current.setFrequency({ every: 1, unit: "month" }));
    await act(async () => {
      await result.current.handleSubmit(fakeSubmitEvent());
    });
    await act(async () => {
      result.current.keepAppointments();
    });

    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(REX, { reschedule: false }));
  });

  it("also offers to re-program when only a catalog-service frequency changed", async () => {
    const withQuick: Pet = {
      ...REX,
      groomingFrequency: { every: 1, unit: "month" },
      avgServiceDuration: 60,
      serviceFrequencies: [{ serviceId: QUICK.id, frequency: { every: 1, unit: "month" } }],
    };
    listAppointments.mockResolvedValue([
      { id: "a1", petId: REX.id, status: "scheduled", date: "2999-01-01" },
    ]);
    const { result } = renderHook(
      () =>
        usePetForm({ pet: withQuick, ownerId: "o1", existingPets: [withQuick], onClose: vi.fn() }),
      { wrapper: createWrapper() },
    );

    act(() => result.current.setValue("serviceFreq", { [QUICK.id]: { every: "15", unit: "day" } }));
    await act(async () => {
      await result.current.handleSubmit(fakeSubmitEvent());
    });

    expect(result.current.stage).toBe("frequency-conflict");
    expect(update).not.toHaveBeenCalled();
  });

  describe("ubicación propia", () => {
    const PINNED: Pet = { ...REX, locationAddress: "Casa verde", lat: 9.37, lng: -83.7 };

    it("requires a map point or a reference when the pet has its own location", async () => {
      const { result } = renderHook(
        () => usePetForm({ ownerId: "o1", existingPets: [], onClose: vi.fn() }),
        { wrapper: createWrapper() },
      );

      act(() => {
        fillRequiredFields(result.current.setValue);
        result.current.setValue("hasOwnLocation", true);
      });
      await act(async () => {
        await result.current.handleSubmit(fakeSubmitEvent());
      });

      expect(result.current.errors.point?.message).toBe(
        "Marcá el punto en el mapa o escribí una dirección.",
      );
      expect(create).not.toHaveBeenCalled();
    });

    it("sends the marked point as coordinates", async () => {
      create.mockResolvedValue({ ...REX, id: "new" });
      const { result } = renderHook(
        () => usePetForm({ ownerId: "o1", existingPets: [], onClose: vi.fn() }),
        { wrapper: createWrapper() },
      );

      act(() => {
        fillRequiredFields(result.current.setValue);
        result.current.setValue("hasOwnLocation", true);
        result.current.setPoint({ lat: 9.37, lng: -83.7 });
      });
      await act(async () => {
        await result.current.handleSubmit(fakeSubmitEvent());
      });

      await waitFor(() => expect(create).toHaveBeenCalled());
      expect(create.mock.calls[0][0]).toMatchObject({
        locationAddress: null,
        locationPoint: { lat: 9.37, lng: -83.7 },
      });
    });

    it("starts checked with the saved point and doesn't resend it when untouched", async () => {
      update.mockResolvedValue(PINNED);
      const { result } = renderHook(
        () => usePetForm({ pet: PINNED, ownerId: "o1", existingPets: [], onClose: vi.fn() }),
        { wrapper: createWrapper() },
      );

      expect(result.current.hasOwnLocation).toBe(true);
      expect(result.current.point).toEqual({ lat: 9.37, lng: -83.7 });
      await act(async () => {
        await result.current.handleSubmit(fakeSubmitEvent());
      });

      await waitFor(() => expect(update).toHaveBeenCalled());
      expect(update.mock.calls[0][1].locationPoint).toBeUndefined();
    });

    it("clears address and point when unchecked, so the owner's location is used", async () => {
      update.mockResolvedValue(REX);
      const { result } = renderHook(
        () => usePetForm({ pet: PINNED, ownerId: "o1", existingPets: [], onClose: vi.fn() }),
        { wrapper: createWrapper() },
      );

      act(() => result.current.setValue("hasOwnLocation", false));
      await act(async () => {
        await result.current.handleSubmit(fakeSubmitEvent());
      });

      await waitFor(() => expect(update).toHaveBeenCalled());
      expect(update.mock.calls[0][1]).toMatchObject({ locationAddress: null, locationPoint: null });
    });
  });
});
