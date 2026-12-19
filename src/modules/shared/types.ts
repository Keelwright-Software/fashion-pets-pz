// Tipos del dominio — reflejan el schema de docs/system_design.md §3.
// Todavía no hay backend: estos tipos alimentan src/modules/shared/mock-data.ts
// hasta que se reemplacen por datos reales de la API.

export type PetSize = "small" | "medium" | "extra_large";

export type GroomingUnit = "day" | "week" | "month";

/** "Cada N días / semanas / meses" — ver shared/lib/grooming-frequency.ts. */
export interface GroomingFrequency {
  every: number;
  unit: GroomingUnit;
}

// "quick_service" = servicio del catálogo (Épica 8): la cita trae `serviceId`.
export type ServiceType = "full_groom" | "quick_service";

export type AppointmentStatus = "scheduled" | "completed" | "cancelled";

export type AppointmentSource = "manual" | "auto_scheduled" | "waiting_list_approval";

export type WaitingListStatus = "active" | "fulfilled" | "cancelled";

export type Weekday =
  "monday" | "tuesday" | "wednesday" | "thursday" | "friday" | "saturday" | "sunday";

export interface Owner {
  id: string;
  name: string;
  phone: string;
  address: string | null;
  lat: number | null;
  lng: number | null;
  fixedVisitDay: Weekday | null;
}

export interface Pet {
  id: string;
  ownerId: string;
  name: string;
  breed: string | null;
  size: PetSize;
  isAggressive: boolean;
  /** Frecuencia de Grooming completo; null = no va a Grooming completo. */
  groomingFrequency: GroomingFrequency | null;
  /** Servicios del catálogo a los que va, cada uno con su frecuencia. */
  serviceFrequencies?: ServiceFrequency[];
  needsPickup: boolean;
  locationAddress: string | null;
  lat: number | null;
  lng: number | null;
  avgServiceDuration: number | null;
  // Solo en las listas generales (GET /pets con q o paginada): para distinguir nombres repetidos.
  ownerName?: string | null;
  // Solo vienen en la ficha del dueño (GET /pets?ownerId=…): resumen de citas.
  lastAppointmentDate?: string | null;
  appointmentCount?: number;
  upcomingAppointmentCount?: number;
}

export interface ServiceFrequency {
  serviceId: string;
  frequency: GroomingFrequency;
}

export interface Appointment {
  id: string;
  petId: string;
  date: string; // ISO yyyy-mm-dd
  startTime: string; // HH:MM
  durationMinutes: number;
  serviceType: ServiceType;
  serviceId: string | null;
  status: AppointmentStatus;
  source: AppointmentSource;
  flaggedReason: string | null;
}

/** Servicio del catálogo (Épica 8), con una duración sugerida por tamaño. */
export interface Service {
  id: string;
  name: string;
  durationSmallMinutes: number;
  durationMediumMinutes: number;
  durationExtraLargeMinutes: number;
  /** Cupo diario del servicio. La capacidad del día es la suma de todos los cupos. */
  maxPetsPerDay: number;
  active: boolean;
}

export interface WaitingListEntry {
  id: string;
  petId: string;
  preferredStartDate: string | null;
  preferredEndDate: string | null;
  status: WaitingListStatus;
  fulfilledAppointmentId: string | null;
  createdAt: string;
}

export interface BlackoutPeriod {
  id: string;
  startDate: string;
  endDate: string;
  label: string | null;
}

export interface ShopConfig {
  /**
   * Cupo diario de Grooming completo. No hay un cupo general: la capacidad del
   * día es la suma de este y los cupos de los servicios activos (ver `dailyCapacity`).
   */
  maxFullGroomPerDay: number;
  /** Días de la semana que se atiende (por defecto lunes a sábado). */
  openWeekdays: Weekday[];
  /**
   * Cupo del día por día de la semana: total de mascotas de todos los
   * servicios (`{ saturday: 5 }`). El día que no está no tiene cupo propio.
   */
  weekdayMaxPets: Partial<Record<Weekday, number>>;
  openTime: string;
  closeTime: string;
}

/**
 * Cupo del día para una fecha puntual (gana sobre el del día de la semana).
 * `scheduledCount`: citas agendadas ese día; si supera `maxPets` el día ya
 * está pasado (nada se mueve solo).
 */
export interface DayCapacityOverride {
  id: string;
  date: string;
  maxPets: number;
  label: string | null;
  scheduledCount: number;
}

export interface MockData {
  owners: Owner[];
  pets: Pet[];
  appointments: Appointment[];
  waitingList: WaitingListEntry[];
  blackoutPeriods: BlackoutPeriod[];
  shopConfig: ShopConfig;
}
