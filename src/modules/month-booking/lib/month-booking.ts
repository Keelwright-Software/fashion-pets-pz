import { DAY_LABEL } from "@/modules/shared/lib/labels";
import { MONTH_NAMES } from "@/modules/shared/lib/date-utils";
import { weekdayOfISO } from "@/modules/shared/lib/open-days";
import type { MonthBookingItem, MonthBookingResult } from "@/modules/shared/lib/month-booking-api";
import type { Weekday } from "@/modules/shared/types";

/** Una fecha que el Admin está armando para una mascota. */
export interface DraftEntry {
  key: string;
  petId: string;
  date: string;
  /** "" = Grooming completo; si no, id del servicio del catálogo. */
  serviceId: string;
  /** Motivo por el que el servidor no la pudo agendar en el último envío. */
  error?: string;
}

/** "2027-01" → "Enero 2027". */
export function monthLabel(month: string): string {
  const [year, m] = month.split("-").map(Number);
  return `${MONTH_NAMES[m - 1]} ${year}`;
}

/** Suma meses a "AAAA-MM". */
export function shiftMonth(month: string, delta: number): string {
  const [year, m] = month.split("-").map(Number);
  const index = year * 12 + (m - 1) + delta;
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, "0")}`;
}

/** Texto sin tildes ni mayúsculas: "martin" encuentra a "Martín". */
function fold(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

/** Si la mascota coincide con la búsqueda por su nombre o el de su dueño. */
export function matchesSearch(pet: { petName: string; ownerName: string }, query: string): boolean {
  const q = fold(query.trim());
  return !q || fold(pet.petName).includes(q) || fold(pet.ownerName).includes(q);
}

/** Aviso si la fecha no cae en el día fijo del dueño (el servidor la rechaza). */
export function fixedDayWarning(date: string, fixedVisitDay: Weekday | null): string | null {
  if (!date || !fixedVisitDay || weekdayOfISO(date) === fixedVisitDay) return null;
  return `No es su día fijo (${DAY_LABEL[fixedVisitDay].toLowerCase()}).`;
}

/** Las fechas listas para enviar: las que tienen fecha elegida. */
export function toBatchItems(entries: readonly DraftEntry[]): MonthBookingItem[] {
  return entries
    .filter((e) => e.date)
    .map((e) => ({ petId: e.petId, date: e.date, serviceId: e.serviceId || null }));
}

/**
 * Después de enviar: las agendadas salen del borrador y las que fallaron se
 * quedan con su motivo, para corregirlas y volver a enviar.
 */
export function applyResults(
  entries: readonly DraftEntry[],
  results: readonly MonthBookingResult[],
): DraftEntry[] {
  const sent = entries.filter((e) => e.date);
  const failed = new Map<string, string>();
  sent.forEach((e, i) => {
    const r = results[i];
    if (r?.status === "failed") failed.set(e.key, r.reason);
  });
  return entries.flatMap((e) => {
    if (!e.date) return [e];
    const reason = failed.get(e.key);
    return reason ? [{ ...e, error: reason }] : [];
  });
}
