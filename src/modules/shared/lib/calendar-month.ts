import { MONTH_NAMES, WEEKDAY_SHORT, addDays, fromISODate, pad2 } from "./date-utils";

// Lógica pura del selector de fechas: la grilla del mes (semana de lunes a
// domingo, como la agenda) y la etiqueta de una fecha elegida.

/** "2027-01-29" → "2027-01-01". */
export function monthStartOf(iso: string): string {
  return `${iso.slice(0, 7)}-01`;
}

/**
 * Las celdas del mes en semanas de lunes a domingo; null para los huecos
 * antes del 1 y después del último día.
 */
export function monthGrid(monthStart: string): (string | null)[][] {
  const first = fromISODate(monthStart);
  const lead = (first.getDay() + 6) % 7; // lunes = 0
  const days = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  const cells: (string | null)[] = Array.from({ length: lead }, () => null);
  for (let d = 0; d < days; d++) cells.push(addDays(monthStart, d));
  while (cells.length % 7 !== 0) cells.push(null);
  const weeks: (string | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

/** "2027-01-01" → "Enero 2027". */
export function monthTitle(monthStart: string): string {
  const d = fromISODate(monthStart);
  return `${MONTH_NAMES[d.getMonth()]} ${d.getFullYear()}`;
}

/** "2027-01-29" → "Vie 29 ene 2027". */
export function pickerLabel(iso: string): string {
  const d = fromISODate(iso);
  return `${WEEKDAY_SHORT[d.getDay()]} ${d.getDate()} ${MONTH_NAMES[d.getMonth()].slice(0, 3).toLowerCase()} ${d.getFullYear()}`;
}

/** Si la fecha cae dentro de [min, max] (los dos opcionales, ISO). */
export function inRange(iso: string, min?: string, max?: string): boolean {
  return (!min || iso >= min) && (!max || iso <= max);
}

/** Mueve el mes visible manteniendo el día 1. */
export function shiftMonthStart(monthStart: string, delta: number): string {
  const d = fromISODate(monthStart);
  const moved = new Date(d.getFullYear(), d.getMonth() + delta, 1);
  return `${moved.getFullYear()}-${pad2(moved.getMonth() + 1)}-01`;
}
