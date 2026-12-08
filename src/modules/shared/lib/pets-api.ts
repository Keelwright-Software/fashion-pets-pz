// Mismo rol que owners-api.ts pero para `Pet` — mapea locationLat/locationLng
// y avgServiceDurationMinutes (API) a lat/lng/avgServiceDuration (frontend).

import { isGroomingUnit } from "./grooming-frequency";
import type { GroomingFrequency, Pet, PetSize } from "../types";
import { apiClient, toQueryString, type Page } from "./api-client";
import type { MapPoint } from "./map-point";

interface PetRecord {
  id: string;
  ownerId: string;
  name: string;
  breed: string | null;
  size: PetSize;
  isAggressive: boolean;
  groomingEvery: number | null;
  groomingUnit: string | null;
  needsPickup: boolean;
  locationAddress: string | null;
  locationLat: string | number | null;
  locationLng: string | number | null;
  avgServiceDurationMinutes: number | null;
  ownerName?: string | null;
  lastAppointmentDate?: string | null;
  appointmentCount?: number;
  upcomingAppointmentCount?: number;
}

function toPet(record: PetRecord): Pet {
  return {
    id: record.id,
    ownerId: record.ownerId,
    name: record.name,
    breed: record.breed,
    size: record.size,
    isAggressive: record.isAggressive,
    groomingFrequency:
      record.groomingEvery != null && record.groomingUnit && isGroomingUnit(record.groomingUnit)
        ? { every: record.groomingEvery, unit: record.groomingUnit }
        : null,
    needsPickup: record.needsPickup,
    locationAddress: record.locationAddress,
    lat: record.locationLat != null ? Number(record.locationLat) : null,
    lng: record.locationLng != null ? Number(record.locationLng) : null,
    avgServiceDuration: record.avgServiceDurationMinutes,
    ownerName: record.ownerName,
    lastAppointmentDate: record.lastAppointmentDate,
    appointmentCount: record.appointmentCount,
    upcomingAppointmentCount: record.upcomingAppointmentCount,
  };
}

export interface PetInput {
  ownerId: string;
  name: string;
  breed: string;
  size: PetSize;
  isAggressive: boolean;
  needsPickup: boolean;
  locationAddress: string | null;
  /** Ver pointChange(): undefined = no cambió, null = se quitó el punto. */
  locationPoint?: MapPoint | null;
  groomingFrequency: GroomingFrequency | null;
  avgServiceDuration: number | null;
  /** yyyy-mm-dd: se registra como una cita completada ese día. */
  lastVisitDate?: string;
}

function toBody(input: PetInput) {
  return {
    ownerId: input.ownerId,
    name: input.name,
    breed: input.breed,
    size: input.size,
    isAggressive: input.isAggressive,
    needsPickup: input.needsPickup,
    locationAddress: input.locationAddress || null,
    ...(input.locationPoint !== undefined && {
      locationLat: input.locationPoint?.lat ?? null,
      locationLng: input.locationPoint?.lng ?? null,
    }),
    groomingEvery: input.groomingFrequency?.every ?? null,
    groomingUnit: input.groomingFrequency?.unit ?? null,
    avgServiceDurationMinutes: input.avgServiceDuration || null,
    ...(input.lastVisitDate && { lastVisitDate: input.lastVisitDate }),
  };
}

export interface ListPetsParams {
  ownerId?: string;
  page?: number;
  limit?: number;
  q?: string;
  [key: string]: string | number | undefined;
}

export const petsApi = {
  list: (params: ListPetsParams = {}) =>
    apiClient
      .get<Page<PetRecord>>(`/pets${toQueryString(params)}`)
      .then((page) => ({ ...page, data: page.data.map(toPet) })),
  get: (id: string) => apiClient.get<PetRecord>(`/pets/${id}`).then(toPet),
  create: (input: PetInput, idempotencyKey: string) =>
    apiClient
      .post<PetRecord>("/pets", toBody(input), {
        headers: { "Idempotency-Key": idempotencyKey },
      })
      .then(toPet),
  update: (id: string, input: PetInput) =>
    apiClient.patch<PetRecord>(`/pets/${id}`, toBody(input)).then(toPet),
  // Duplicados o mascotas que fallecieron: el API borra también sus citas.
  remove: (id: string) => apiClient.delete<void>(`/pets/${id}`),
};
