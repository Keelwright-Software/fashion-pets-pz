import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";

import { ApiError } from "@/modules/shared/lib/api-client";

import { usePetReschedule } from "./usePetReschedule";

const previewPet = vi.fn();
const runPet = vi.fn();

vi.mock("@/modules/shared/lib/scheduling-api", () => ({
  schedulingApi: {
    previewPet: (...args: unknown[]) => previewPet(...args),
    runPet: (...args: unknown[]) => runPet(...args),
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

const REX = { petId: "rex", petName: "Rex", ownerName: "Ana Mora" };
const PREVIEW = {
  petId: "rex",
  years: [2027],
  pets: [REX],
  kept: [],
  toDelete: [{ ...REX, id: "a1", date: "2027-01-05", service: "Grooming completo" }],
  toCreate: [
    {
      ...REX,
      date: "2027-01-05",
      service: "Grooming completo",
      flaggedReason: null,
      shiftDetail: null,
    },
    {
      ...REX,
      date: "2027-01-27",
      service: "Grooming completo",
      flaggedReason: "Movida 7 días de su fecha ideal (2027-01-20) por bloqueo o capacidad.",
      shiftDetail: "Fechas probadas: 1 día con el cupo de Grooming completo lleno.",
    },
  ],
  unplaced: [],
  skipped: [],
};

beforeEach(() => {
  previewPet.mockReset();
  runPet.mockReset();
  previewPet.mockResolvedValue(PREVIEW);
});

describe("usePetReschedule", () => {
  it("loads the preview for that pet and writes nothing until confirmed", async () => {
    const { result } = renderHook(() => usePetReschedule("rex", vi.fn()), {
      wrapper: createWrapper(),
    });
    await waitFor(() => expect(result.current.preview).toEqual(PREVIEW));
    expect(previewPet).toHaveBeenCalledWith("rex");
    expect(runPet).not.toHaveBeenCalled();
  });

  it("confirming runs it and shows the report", async () => {
    const report = { petId: "rex", years: [2027], deleted: 1, created: 2, pets: [REX] };
    runPet.mockResolvedValue({ ...report, unplaced: [], waitlisted: [], skipped: [], failed: [] });
    const { result } = renderHook(() => usePetReschedule("rex", vi.fn()), {
      wrapper: createWrapper(),
    });
    await waitFor(() => expect(result.current.preview).not.toBeNull());
    act(() => result.current.confirm());
    await waitFor(() => expect(result.current.report).toMatchObject(report));
    expect(runPet).toHaveBeenCalledWith("rex");
  });

  it("shows the API's reason when it refuses (hand-loaded appointments, no agenda yet)", async () => {
    previewPet.mockRejectedValue(
      new ApiError(409, [
        "Rex tiene sus citas de 2027 cargadas a mano: no se re-programa automáticamente.",
      ]),
    );
    const { result } = renderHook(() => usePetReschedule("rex", vi.fn()), {
      wrapper: createWrapper(),
    });
    await waitFor(() => expect(result.current.previewError).toContain("cargadas a mano"));
  });

  it("does not close while it is running", async () => {
    runPet.mockReturnValue(new Promise(() => undefined));
    const onClose = vi.fn();
    const { result } = renderHook(() => usePetReschedule("rex", onClose), {
      wrapper: createWrapper(),
    });
    await waitFor(() => expect(result.current.preview).not.toBeNull());
    act(() => result.current.confirm());
    await waitFor(() => expect(result.current.running).toBe(true));
    act(() => result.current.close());
    expect(onClose).not.toHaveBeenCalled();
  });
});
