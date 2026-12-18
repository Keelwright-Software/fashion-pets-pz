import type { DayCapacityOverride } from "../types";
import { apiClient } from "./api-client";

export interface DayCapacityInput {
  date: string;
  maxPets: number;
  label: string | null;
}

// Cupo del día por fecha (2026-12-18). La fecha no se edita: para otra fecha
// se borra y se agrega otro. En la edición, `label: ""` quita la etiqueta.
export const dayCapacityApi = {
  list: () => apiClient.get<DayCapacityOverride[]>("/day-capacity-overrides"),
  create: ({ label, ...rest }: DayCapacityInput) =>
    apiClient.post<DayCapacityOverride>(
      "/day-capacity-overrides",
      label ? { ...rest, label } : rest,
    ),
  update: (id: string, input: { maxPets: number; label: string | null }) =>
    apiClient.patch<DayCapacityOverride>(`/day-capacity-overrides/${id}`, {
      maxPets: input.maxPets,
      label: input.label ?? "",
    }),
  remove: (id: string) => apiClient.delete<void>(`/day-capacity-overrides/${id}`),
};
