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

// Re-programar una mascota (2026-12-18): al cambiar su frecuencia se borran
// sus citas automáticas futuras y el motor las vuelve a agendar. Va con las
// que vienen con ella (mismo dueño o pareja/grupo).

export interface PetRef {
  petId: string;
  petName: string;
  ownerName: string;
}

export interface PetRescheduleExisting extends PetRef {
  id: string;
  date: string;
  /** "Grooming completo" o el nombre del servicio del catálogo. */
  service: string;
}

export interface PetRescheduleNew extends PetRef {
  date: string;
  service: string;
  /** Aviso de la cita (corrida de su fecha ideal, va con otra mascota…). */
  flaggedReason: string | null;
  /** Si se corrió: qué descartó las fechas anteriores (cupo lleno, bloqueo…). */
  shiftDetail: string | null;
}

export interface PetRescheduleUnplaced extends SchedulingPetNote {
  service: string;
  dueDate: string;
  /** Cuántas fechas descartó cada regla. */
  detail?: string;
}

export interface PetReschedulePreview {
  petId: string;
  /** Años con agenda programada que se re-planifican, desde mañana. */
  years: number[];
  /** Las que se re-programan: la mascota y las que vienen con ella. */
  pets: PetRef[];
  /** Compañeras con citas cargadas a mano: no se tocan. */
  kept: PetRef[];
  toDelete: PetRescheduleExisting[];
  toCreate: PetRescheduleNew[];
  unplaced: PetRescheduleUnplaced[];
  skipped: SchedulingPetNote[];
}

export interface PetRescheduleReport {
  petId: string;
  years: number[];
  deleted: number;
  created: number;
  pets: PetRef[];
  unplaced: PetRescheduleUnplaced[];
  waitlisted: SchedulingUnplacedNote[];
  skipped: SchedulingPetNote[];
  failed: SchedulingPetNote[];
}

// Re-programar toda la agenda (2026-12-21): borra solo las automáticas futuras
// sin editar y el motor las vuelve a agendar. Las manuales, las automáticas
// movidas o editadas a mano y las mascotas con agenda cargada a mano no se tocan.

export interface AgendaReschedulePreview {
  /** Años con agenda programada que se re-planifican, desde mañana. */
  years: number[];
  toDelete: number;
  toCreate: number;
  /** Mascotas que se re-programan. */
  pets: number;
  /** Automáticas movidas o editadas a mano que se respetan. */
  edited: number;
  /** Mascotas con citas cargadas a mano: no se tocan. */
  kept: PetRef[];
  byService?: SchedulingServiceCount[];
  unplaced: PetRescheduleUnplaced[];
  skipped: SchedulingPetNote[];
}

export interface AgendaRescheduleReport {
  years: number[];
  deleted: number;
  created: number;
  kept: PetRef[];
  unplaced: PetRescheduleUnplaced[];
  waitlisted: SchedulingUnplacedNote[];
  skipped: SchedulingPetNote[];
  failed: SchedulingPetNote[];
}

export const schedulingApi = {
  preview: () => apiClient.get<SchedulingPreview>("/scheduling/preview"),
  run: () => apiClient.post<SchedulingReport>("/scheduling/run", {}),
  previewAgenda: () => apiClient.get<AgendaReschedulePreview>("/scheduling/reschedule/preview"),
  runAgenda: () => apiClient.post<AgendaRescheduleReport>("/scheduling/reschedule/run", {}),
  previewPet: (petId: string) =>
    apiClient.get<PetReschedulePreview>(`/scheduling/pets/${encodeURIComponent(petId)}/preview`),
  runPet: (petId: string) =>
    apiClient.post<PetRescheduleReport>(`/scheduling/pets/${encodeURIComponent(petId)}/run`, {}),
};
