import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";

import { usePetOptions } from "./usePetOptions";

const listPets = vi.fn();
const listOwners = vi.fn();

vi.mock("../lib/pets-api", () => ({
  petsApi: { list: (...a: unknown[]) => listPets(...a) },
}));
vi.mock("../lib/owners-api", () => ({
  ownersApi: { list: (...a: unknown[]) => listOwners(...a) },
}));
vi.mock("../lib/supabase-client", () => ({
  supabase: { auth: { getSession: () => Promise.resolve({ data: { session: null } }) } },
}));

function createWrapper() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  };
}

// Imita al API: páginas de a `limit` (máximo 100) en orden alfabético.
function paged<T>(rows: T[]) {
  return ({ page = 1, limit = 20 }: { page?: number; limit?: number }) => {
    if (limit > 100) return Promise.reject(new Error("limit must not be greater than 100"));
    const start = (page - 1) * limit;
    return Promise.resolve({
      data: rows.slice(start, start + limit),
      total: rows.length,
      page,
      limit,
    });
  };
}

const pad = (i: number) => String(i).padStart(3, "0");
// Producción: más de 100 mascotas y dueños. "Wicca Prueba" (caso real del
// 2026-12-08) queda última en orden alfabético, en la segunda página.
const OWNERS = Array.from({ length: 140 }, (_, i) => ({
  id: `o${pad(i)}`,
  name: `Dueño ${pad(i)}`,
}));
const PETS = [
  ...Array.from({ length: 149 }, (_, i) => ({
    id: `p${pad(i)}`,
    name: `Mascota ${pad(i)}`,
    size: "medium",
    ownerId: `o${pad(i % 140)}`,
  })),
  { id: "p-wicca", name: "Wicca Prueba", size: "small", ownerId: "o139" },
];

beforeEach(() => {
  vi.clearAllMocks();
  listPets.mockImplementation(paged(PETS));
  listOwners.mockImplementation(paged(OWNERS));
});

describe("usePetOptions", () => {
  it("ofrece mascotas más allá de la 100 (todas las páginas), con su dueño", async () => {
    const { result } = renderHook(() => usePetOptions(), { wrapper: createWrapper() });

    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.petOptions).toHaveLength(150);
    expect(result.current.petOptions).toContainEqual({
      id: "p-wicca",
      label: "Wicca Prueba — Dueño 139",
    });
    // La mascota 101+ también está en `pets` (duración, tamaño, día fijo).
    expect(result.current.pets.find((p) => p.id === "p-wicca")?.size).toBe("small");
    expect(result.current.ownersById.get("o139")?.name).toBe("Dueño 139");
    expect(listPets).toHaveBeenCalledWith({ page: 1, limit: 100 });
    expect(listPets).toHaveBeenCalledWith({ page: 2, limit: 100 });
    expect(listPets).toHaveBeenCalledTimes(2);
    expect(listOwners).toHaveBeenCalledTimes(2);
  });
});
