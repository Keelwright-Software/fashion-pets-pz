import { apiClient } from "./api-client";
import type { PetSize, Weekday } from "../types";

// Agendado semiautomático: el Admin elige mes, mascotas, fechas y servicio;
// la hora la calcula el servidor y cada cita pasa por las reglas de siempre.

export interface MonthBookingPet {
  petId: string;
  petName: string;
  ownerName: string;
  size: PetSize | string;
  fixedVisitDay: Weekday | null;
  avgServiceDurationMinutes: number | null;
  /** Cuándo le toca según su frecuencia (ISO), o null sin historial/frecuencia. */
  dueDate: string | null;
  /** Le toca este mes o ya venía atrasada. */
  dueThisMonth: boolean;
  /** Citas no canceladas que ya tiene en el mes (ISO). */
  scheduledDates: string[];
}

export interface MonthBookingData {
  month: string;
  start: string;
  end: string;
  pets: MonthBookingPet[];
}

export interface MonthBookingItem {
  petId: string;
  date: string;
  /** null = Grooming completo. */
  serviceId: string | null;
}

export type MonthBookingResult = MonthBookingItem &
  (
    | { status: "created"; appointmentId: string; startTime: string }
    | { status: "failed"; reason: string }
  );

export interface MonthBookingReport {
  created: number;
  failed: number;
  /** En el mismo orden que los ítems enviados. */
  results: MonthBookingResult[];
}

export const monthBookingApi = {
  month: (month: string) =>
    apiClient.get<MonthBookingData>(`/month-booking?month=${encodeURIComponent(month)}`),
  book: (items: MonthBookingItem[]) =>
    apiClient.post<MonthBookingReport>("/month-booking", { items }),
};
