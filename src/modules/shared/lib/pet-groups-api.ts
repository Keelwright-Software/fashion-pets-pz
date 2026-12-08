import { apiClient } from "./api-client";

export interface PetGroupMember {
  petId: string;
  name: string;
  size: string;
  ownerId: string;
  ownerName: string;
  groomingEvery: number | null;
  groomingUnit: string | null;
  avgServiceDurationMinutes: number | null;
}

/** Mascotas que van juntas: el mismo día, una detrás de la otra (en este orden). */
export interface PetGroup {
  id: string;
  members: PetGroupMember[];
}

export const petGroupsApi = {
  list: () => apiClient.get<PetGroup[]>("/pet-groups"),
  create: (petIds: string[]) => apiClient.post<PetGroup>("/pet-groups", { petIds }),
  update: (id: string, petIds: string[]) =>
    apiClient.put<PetGroup>(`/pet-groups/${id}`, { petIds }),
  remove: (id: string) => apiClient.delete<void>(`/pet-groups/${id}`),
};
