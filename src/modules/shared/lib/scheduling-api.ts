import { apiClient } from "./api-client";

// HU-3.1 — motor de agenda anual. El año objetivo (año actual + 1) lo
// decide el servidor con la zona de Costa Rica, no el reloj del navegador.

export interface SchedulingPetNote {
  petId: string;
  petName: string;
  /** Para distinguir mascotas con el mismo nombre ("" si no se conoce). */
  ownerName: string;
  reason: string;
}

/** Un ciclo que no encontró ningún día posible hasta fin de año. No se escribe en ningún lado. */
export interface SchedulingUnplacedNote extends SchedulingPetNote {
  dueDate: string;
}

export interface SchedulingPetCount {
  petId: string;
  petName: string;
  count: number;
}

/** Citas de cada servicio (serviceId null = Grooming completo). */
export interface SchedulingServiceCount {
  serviceId: string | null;
  name: string;
  count: number;
}

export interface SchedulingPreview {
  targetYear: number;
  appointmentsToCreate: number;
  byService?: SchedulingServiceCount[];
  pets: SchedulingPetCount[];
  unplaced: SchedulingUnplacedNote[];
  skipped: SchedulingPetNote[];
  /** Días abiertos y sin bloqueo que igual quedarían con menos de 2 citas. */
  sparseDays?: { date: string; count: number }[];
  /** Cuándo se crearon por última vez citas automáticas para ese año (ISO), o null. */
  lastScheduledAt: string | null;
}

export interface SchedulingReport {
  targetYear: number;
  created: number;
  byService?: SchedulingServiceCount[];
  pets: SchedulingPetCount[];
  unplaced: SchedulingUnplacedNote[];
  skipped: SchedulingPetNote[];
  failed: SchedulingPetNote[];
  /** Las que no tuvieron lugar en el año y se anotaron en la lista de espera. */
  waitlisted?: SchedulingUnplacedNote[];
}

export const schedulingApi = {
  preview: () => apiClient.get<SchedulingPreview>("/scheduling/preview"),
  run: () => apiClient.post<SchedulingReport>("/scheduling/run", {}),
};
