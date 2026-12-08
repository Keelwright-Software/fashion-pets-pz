import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";

import { usePetGroupsSection } from "./usePetGroupsSection";
import type { PetGroup } from "@/modules/shared/lib/pet-groups-api";

const member = (petId: string, name: string) => ({
  petId,
  name,
  size: "small",
  ownerId: `o-${petId}`,
  ownerName: `Dueño de ${name}`,
  groomingEvery: 1,
  groomingUnit: "month",
  avgServiceDurationMinutes: 60,
});
const LUNA_MAX: PetGroup = { id: "g1", members: [member("luna", "Luna"), member("max", "Max")] };

const list = vi.fn();
const create = vi.fn();
const update = vi.fn();
const remove = vi.fn();
const searchPets = vi.fn();

vi.mock("@/modules/shared/lib/pet-groups-api", () => ({
  petGroupsApi: {
    list: () => list(),
    create: (...args: unknown[]) => create(...args),
    update: (...args: unknown[]) => update(...args),
    remove: (...args: unknown[]) => remove(...args),
  },
}));
vi.mock("@/modules/shared/lib/pets-api", () => ({
  petsApi: { list: (...args: unknown[]) => searchPets(...args) },
}));
vi.mock("@/modules/shared/lib/supabase-client", () => ({
  supabase: { auth: { getSession: () => Promise.resolve({ data: { session: null } }) } },
}));

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

const pet = (id: string, name: string, ownerName: string) => ({ id, name, ownerName });

beforeEach(() => {
  list.mockReset().mockResolvedValue([LUNA_MAX]);
  create.mockReset().mockResolvedValue({ id: "g2", members: [] });
  update.mockReset().mockResolvedValue(LUNA_MAX);
  remove.mockReset().mockResolvedValue(undefined);
  searchPets.mockReset().mockImplementation(({ q }: { q: string }) =>
    Promise.resolve({
      data:
        q === "cho"
          ? [pet("choco", "Choco", "Ana")]
          : q === "wic"
            ? [pet("wicca", "Wicca", "Luis")]
            : [pet("luna", "Luna", "Dueño de Luna")],
    }),
  );
});
afterEach(() => cleanup());

async function searchAndAdd(
  result: { current: ReturnType<typeof usePetGroupsSection> },
  q: string,
) {
  act(() => result.current.setSearch(q));
  await waitFor(() => expect(result.current.results).toHaveLength(1), { timeout: 2000 });
  act(() => result.current.add(result.current.results[0]!));
}

describe("usePetGroupsSection", () => {
  it("builds a pair from a name search and saves it in order", async () => {
    const { result } = renderHook(() => usePetGroupsSection(), { wrapper });
    await waitFor(() => expect(result.current.groups).toHaveLength(1));

    act(() => result.current.openNew());
    expect(result.current.canSave).toBe(false);
    await searchAndAdd(result, "cho");
    await searchAndAdd(result, "wic");
    act(() => result.current.move(1, -1));
    expect(result.current.selected.map((p) => p.name)).toEqual(["Wicca", "Choco"]);

    act(() => result.current.save());
    await waitFor(() => expect(create).toHaveBeenCalledWith(["wicca", "choco"]));
    await waitFor(() => expect(result.current.editing).toBeNull());
  });

  it("marks a pet that already goes with another group and does not add it", async () => {
    const { result } = renderHook(() => usePetGroupsSection(), { wrapper });
    await waitFor(() => expect(result.current.groups).toHaveLength(1));

    act(() => result.current.openNew());
    act(() => result.current.setSearch("lun"));
    await waitFor(() => expect(result.current.results).toHaveLength(1), { timeout: 2000 });
    expect(result.current.results[0]?.takenBy).toBe("Max");
    act(() => result.current.add(result.current.results[0]!));
    expect(result.current.selected).toEqual([]);
  });

  it("edits a group by replacing its members", async () => {
    const { result } = renderHook(() => usePetGroupsSection(), { wrapper });
    await waitFor(() => expect(result.current.groups).toHaveLength(1));

    act(() => result.current.openEdit(LUNA_MAX));
    act(() => result.current.removeSelected("max"));
    await searchAndAdd(result, "cho");
    act(() => result.current.save());
    await waitFor(() => expect(update).toHaveBeenCalledWith("g1", ["luna", "choco"]));
  });

  it("removes a group after confirming", async () => {
    const { result } = renderHook(() => usePetGroupsSection(), { wrapper });
    await waitFor(() => expect(result.current.groups).toHaveLength(1));
    act(() => result.current.askRemove(LUNA_MAX));
    act(() => result.current.confirmRemove());
    await waitFor(() => expect(remove).toHaveBeenCalledWith("g1"));
    await waitFor(() => expect(result.current.removing).toBeNull());
  });

  it("shows the API error when saving fails", async () => {
    create.mockRejectedValue(new Error("boom"));
    const { result } = renderHook(() => usePetGroupsSection(), { wrapper });
    act(() => result.current.openNew());
    await searchAndAdd(result, "cho");
    await searchAndAdd(result, "wic");
    act(() => result.current.save());
    await waitFor(() => expect(result.current.error).not.toBeNull());
  });
});
