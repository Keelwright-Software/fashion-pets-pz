import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { Service, ShopConfig } from "@/modules/shared/types";

import { useCapacityForm } from "./useCapacityForm";

const impact = vi.fn();
const update = vi.fn();
const get = vi.fn();
const updateService = vi.fn();

vi.mock("@/modules/shared/lib/shop-config-api", () => ({
  shopConfigApi: {
    impact: (...args: unknown[]) => impact(...args),
    update: (...args: unknown[]) => update(...args),
    get: (...args: unknown[]) => get(...args),
  },
}));

vi.mock("@/modules/shared/lib/services-api", () => ({
  servicesApi: { update: (...args: unknown[]) => updateService(...args) },
}));

vi.mock("@/modules/shared/lib/supabase-client", () => ({
  supabase: { auth: { getSession: () => Promise.resolve({ data: { session: null } }) } },
}));

const CONFIG: ShopConfig = {
  maxFullGroomPerDay: 7,
  openWeekdays: ["monday"],
  weekdayMaxPets: {},
  openTime: "09:00",
  closeTime: "18:00",
};

const QUICK: Service = {
  id: "svc-quick",
  name: "Servicio rápido",
  durationSmallMinutes: 20,
  durationMediumMinutes: 20,
  durationExtraLargeMinutes: 20,
  maxPetsPerDay: 1,
  active: true,
};

// Mismos disparadores que la card real (ConfigView.tsx / ShopConfigSaveModals.tsx).
function CapacityForm() {
  const { register, errors, handleSubmit, save, total } = useCapacityForm(CONFIG, [QUICK]);
  return (
    <form onSubmit={handleSubmit}>
      <input aria-label="groom" {...register("maxFullGroomPerDay")} />
      <input aria-label="quick" {...register(`services.${QUICK.id}`)} />
      <span>{errors.maxFullGroomPerDay?.message}</span>
      <span>{errors.services?.[QUICK.id]?.message}</span>
      <span>Total {total}</span>
      <button type="submit">Guardar</button>
      {save.pending ? (
        <button type="button" onClick={save.cancelPending}>
          Cancelar aviso
        </button>
      ) : null}
      {save.scanFailed ? (
        <button type="button" onClick={save.dismissScanFailed}>
          Cancelar revisión
        </button>
      ) : null}
    </form>
  );
}

function renderForm() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <CapacityForm />
    </QueryClientProvider>,
  );
  return {
    groom: screen.getByLabelText("groom") as HTMLInputElement,
    quick: screen.getByLabelText("quick") as HTMLInputElement,
  };
}

afterEach(cleanup);

beforeEach(() => {
  impact.mockReset();
  update.mockReset();
  get.mockReset();
  updateService.mockReset();
  get.mockResolvedValue(CONFIG);
  update.mockImplementation((input: Partial<ShopConfig>) =>
    Promise.resolve({ ...CONFIG, ...input }),
  );
  updateService.mockResolvedValue(QUICK);
});

describe("useCapacityForm — todos los cupos en una card", () => {
  it("shows every cap and the day's total (their sum)", () => {
    const { groom, quick } = renderForm();
    expect(groom.value).toBe("7");
    expect(quick.value).toBe("1");
    expect(screen.getByText("Total 8")).toBeTruthy();
  });

  it("updates the total live as the Admin types", () => {
    const { quick } = renderForm();
    fireEvent.change(quick, { target: { value: "3" } });
    expect(screen.getByText("Total 10")).toBeTruthy();
  });

  it("saves a service cap without touching the shop config or scanning", async () => {
    const { quick } = renderForm();
    fireEvent.change(quick, { target: { value: "2" } });
    fireEvent.click(screen.getByText("Guardar"));
    await waitFor(() =>
      expect(updateService).toHaveBeenCalledWith("svc-quick", { maxPetsPerDay: 2 }),
    );
    expect(update).not.toHaveBeenCalled();
    expect(impact).not.toHaveBeenCalled();
  });

  it("saves the full-groom cap and a service cap together, scanning only the full-groom change", async () => {
    impact.mockResolvedValue({ outOfHours: [], overCapacityDays: [] });
    const { groom, quick } = renderForm();
    fireEvent.change(groom, { target: { value: "6" } });
    fireEvent.change(quick, { target: { value: "2" } });
    fireEvent.click(screen.getByText("Guardar"));
    await waitFor(() => expect(update).toHaveBeenCalledWith({ maxFullGroomPerDay: 6 }));
    expect(updateService).toHaveBeenCalledWith("svc-quick", { maxPetsPerDay: 2 });
    expect(impact.mock.calls[0]?.[0]).toEqual({ maxFullGroomPerDay: 6 });
  });

  it("restores the saved values when the Admin cancels the impact warning", async () => {
    impact.mockResolvedValue({
      outOfHours: [],
      overCapacityDays: [{ date: "2027-01-15", count: 7 }],
    });
    const { groom } = renderForm();
    fireEvent.change(groom, { target: { value: "5" } });
    fireEvent.click(screen.getByText("Guardar"));
    fireEvent.click(await screen.findByText("Cancelar aviso"));
    await waitFor(() => expect(groom.value).toBe("7"));
    expect(update).not.toHaveBeenCalled();
    expect(updateService).not.toHaveBeenCalled();
  });

  it("restores the saved value when the Admin dismisses a failed impact scan", async () => {
    impact.mockRejectedValue(new Error("network"));
    const { groom } = renderForm();
    fireEvent.change(groom, { target: { value: "5" } });
    fireEvent.click(screen.getByText("Guardar"));
    fireEvent.click(await screen.findByText("Cancelar revisión"));
    await waitFor(() => expect(groom.value).toBe("7"));
  });

  it("asks for each cap when it's cleared", async () => {
    const { groom, quick } = renderForm();
    fireEvent.change(groom, { target: { value: "" } });
    fireEvent.change(quick, { target: { value: "" } });
    fireEvent.click(screen.getByText("Guardar"));
    expect(await screen.findByText("Ingresá cuántos grooming completos por día.")).toBeTruthy();
    expect(screen.getByText("Ingresá cuántas mascotas por día.")).toBeTruthy();
    expect(impact).not.toHaveBeenCalled();
    expect(updateService).not.toHaveBeenCalled();
  });
});
