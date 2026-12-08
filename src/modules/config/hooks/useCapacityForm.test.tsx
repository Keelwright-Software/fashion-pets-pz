import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { ShopConfig } from "@/modules/shared/types";

import { useCapacityForm } from "./useCapacityForm";

const impact = vi.fn();
const update = vi.fn();

vi.mock("@/modules/shared/lib/shop-config-api", () => ({
  shopConfigApi: {
    impact: (...args: unknown[]) => impact(...args),
    update: (...args: unknown[]) => update(...args),
  },
}));

vi.mock("@/modules/shared/lib/supabase-client", () => ({
  supabase: { auth: { getSession: () => Promise.resolve({ data: { session: null } }) } },
}));

const CONFIG: ShopConfig = {
  maxPetsPerDay: 6,
  maxFullGroomPerDay: 4,
  openWeekdays: ["monday"],
  openTime: "09:00",
  closeTime: "18:00",
};

// Mismos disparadores que los modales reales (ShopConfigSaveModals.tsx).
function CapacityForm({ config = CONFIG }: { config?: ShopConfig }) {
  const { register, errors, handleSubmit, save } = useCapacityForm(config);
  return (
    <form onSubmit={handleSubmit}>
      <input aria-label="max" {...register("maxPetsPerDay")} />
      <input aria-label="groom" {...register("maxFullGroomPerDay")} />
      <span>{errors.maxFullGroomPerDay?.message}</span>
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

function renderForm(config?: ShopConfig) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <CapacityForm config={config} />
    </QueryClientProvider>,
  );
  return screen.getByLabelText("max") as HTMLInputElement;
}

afterEach(cleanup);

beforeEach(() => {
  impact.mockReset();
  update.mockReset();
});

describe("useCapacityForm (HU-4.2)", () => {
  it("restores the saved value when the Admin cancels the impact warning", async () => {
    impact.mockResolvedValue({
      outOfHours: [],
      overCapacityDays: [{ date: "2027-01-15", count: 6 }],
    });
    const input = renderForm();
    expect(input.value).toBe("6");

    fireEvent.change(input, { target: { value: "5" } });
    fireEvent.click(screen.getByText("Guardar"));
    fireEvent.click(await screen.findByText("Cancelar aviso"));
    await waitFor(() => expect(input.value).toBe("6"));
    expect(update).not.toHaveBeenCalled();
  });

  it("restores the saved value when the Admin dismisses a failed impact scan", async () => {
    impact.mockRejectedValue(new Error("network"));
    const input = renderForm();

    fireEvent.change(input, { target: { value: "5" } });
    fireEvent.click(screen.getByText("Guardar"));
    fireEvent.click(await screen.findByText("Cancelar revisión"));
    await waitFor(() => expect(input.value).toBe("6"));
  });

  it("saves the general and the full-groom caps together", async () => {
    impact.mockResolvedValue({ outOfHours: [], overCapacityDays: [] });
    update.mockResolvedValue({ ...CONFIG, maxFullGroomPerDay: 3 });
    renderForm();

    fireEvent.change(screen.getByLabelText("groom"), { target: { value: "3" } });
    fireEvent.click(screen.getByText("Guardar"));
    await waitFor(() => expect(update).toHaveBeenCalled());
    expect(update.mock.calls[0]?.[0]).toEqual({ maxPetsPerDay: 6, maxFullGroomPerDay: 3 });
  });

  it("asks for the full-groom cap while it's still undefined", async () => {
    renderForm({ ...CONFIG, maxFullGroomPerDay: null });
    expect((screen.getByLabelText("groom") as HTMLInputElement).value).toBe("");

    fireEvent.click(screen.getByText("Guardar"));
    expect(await screen.findByText("Ingresá cuántos grooming completos por día.")).toBeTruthy();
    expect(impact).not.toHaveBeenCalled();
  });
});
