import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { ShopConfig } from "@/modules/shared/types";

import { relevantImpact } from "./useShopConfigSave";
import { useWeekdayCapsForm } from "./useWeekdayCapsForm";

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
  maxFullGroomPerDay: 7,
  openWeekdays: ["friday", "saturday"],
  weekdayMaxPets: { saturday: 6 },
  openTime: "09:00",
  closeTime: "18:00",
};

function Form() {
  const { register, errors, handleSubmit, save } = useWeekdayCapsForm(CONFIG);
  return (
    <form onSubmit={handleSubmit}>
      <input aria-label="friday" {...register("days.friday")} />
      <input aria-label="saturday" {...register("days.saturday")} />
      <span>{errors.days?.friday?.message}</span>
      <button type="submit">Guardar</button>
      {save.pending ? <span>Aviso {save.pending.impact.overDayCapDays.length}</span> : null}
    </form>
  );
}

function renderForm() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <Form />
    </QueryClientProvider>,
  );
}

const SAT_DAY = { date: "2027-01-02", count: 7, max: 6, source: "weekday" as const };
const EVE_DAY = { date: "2027-12-24", count: 8, max: 5, source: "date" as const };

describe("useWeekdayCapsForm (cupo del día por día de la semana)", () => {
  beforeEach(() => {
    impact.mockReset();
    update.mockReset();
    update.mockImplementation((input: Partial<ShopConfig>) =>
      Promise.resolve({ ...CONFIG, ...input }),
    );
  });
  afterEach(cleanup);

  it("loads the saved caps and saves the whole map (empty = no cap of its own)", async () => {
    impact.mockResolvedValue({ outOfHours: [], overCapacityDays: [], overDayCapDays: [] });
    renderForm();
    expect(screen.getByLabelText<HTMLInputElement>("saturday").value).toBe("6");
    fireEvent.change(screen.getByLabelText("friday"), { target: { value: "4" } });
    fireEvent.change(screen.getByLabelText("saturday"), { target: { value: "" } });
    fireEvent.click(screen.getByText("Guardar"));
    await waitFor(() => expect(update).toHaveBeenCalledWith({ weekdayMaxPets: { friday: 4 } }));
    expect(impact.mock.calls[0]?.[0]).toEqual({ weekdayMaxPets: { friday: 4 } });
  });

  it("rejects a cap that isn't a positive integer", async () => {
    renderForm();
    fireEvent.change(screen.getByLabelText("friday"), { target: { value: "0" } });
    fireEvent.click(screen.getByText("Guardar"));
    expect(await screen.findByText("Debe ser un número entero positivo (mayor a 0).")).toBeTruthy();
    expect(update).not.toHaveBeenCalled();
  });

  it("warns about weekdays already over the new cap before saving; date caps are not listed", async () => {
    impact.mockResolvedValue({
      outOfHours: [],
      overCapacityDays: [],
      overDayCapDays: [SAT_DAY, EVE_DAY],
    });
    renderForm();
    fireEvent.change(screen.getByLabelText("saturday"), { target: { value: "5" } });
    fireEvent.click(screen.getByText("Guardar"));
    expect(await screen.findByText("Aviso 1")).toBeTruthy();
    expect(update).not.toHaveBeenCalled();
  });

  it("doesn't scan when every cap is removed (nothing can end up over)", async () => {
    renderForm();
    fireEvent.change(screen.getByLabelText("saturday"), { target: { value: "" } });
    fireEvent.click(screen.getByText("Guardar"));
    await waitFor(() => expect(update).toHaveBeenCalledWith({ weekdayMaxPets: {} }));
    expect(impact).not.toHaveBeenCalled();
  });
});

describe("relevantImpact", () => {
  it("each section only gets what it changes", () => {
    const all = {
      outOfHours: [],
      overCapacityDays: [{ date: "2027-01-02", count: 9 }],
      overDayCapDays: [SAT_DAY, EVE_DAY],
    };
    expect(relevantImpact("dayCap", all).overDayCapDays).toEqual([SAT_DAY]);
    expect(relevantImpact("dayCap", all).overCapacityDays).toEqual([]);
    expect(relevantImpact("capacity", all).overDayCapDays).toEqual([]);
  });
});
