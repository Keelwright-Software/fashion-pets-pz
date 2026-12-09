import { MONTH_NAMES, WEEKDAY_NAMES, addDays, fromISODate } from "@/modules/shared/lib/date-utils";
import { isOpenDayISO } from "@/modules/shared/lib/open-days";
import type { Appointment, BlackoutPeriod, Weekday } from "@/modules/shared/types";

// Vista Lista de la Agenda (pedido de la clienta, 2026-12-08): las citas de
// Semana/Mes una debajo de la otra, día por día, y en Año los meses con sus
// días. Se muestran también los días abiertos sin citas y los bloqueados,
// para que se vea de un vistazo qué día quedó libre.

export interface ListDay {
  iso: string;
  /** "Martes 8 de diciembre" */
  label: string;
  /** Nombre del bloqueo que cae ese día ("" si no tiene nombre); null si no hay bloqueo. */
  blackout: string | null;
  /** Día que no se atiende: solo aparece si igual tiene citas. */
  closed: boolean;
  /** Citas del día por hora; las canceladas al final de su hora. */
  appointments: Appointment[];
  /** Citas que ocupan lugar (no canceladas). */
  active: number;
}

export function dayLabel(iso: string): string {
  const d = fromISODate(iso);
  return `${WEEKDAY_NAMES[d.getDay()]} ${d.getDate()} de ${MONTH_NAMES[d.getMonth()].toLowerCase()}`;
}

function blackoutOn(iso: string, periods: readonly BlackoutPeriod[]): string | null {
  const p = periods.find((b) => iso >= b.startDate && iso <= b.endDate);
  return p ? (p.label ?? "") : null;
}

/** Días de `from` a `to` (inclusive) con sus citas, listos para la lista. */
export function listDays(
  from: string,
  to: string,
  appointments: readonly Appointment[],
  blackouts: readonly BlackoutPeriod[],
  openWeekdays: readonly Weekday[],
): ListDay[] {
  const byDate = new Map<string, Appointment[]>();
  for (const a of appointments) {
    if (a.date < from || a.date > to) continue;
    byDate.set(a.date, [...(byDate.get(a.date) ?? []), a]);
  }
  const days: ListDay[] = [];
  for (let iso = from; iso <= to; iso = addDays(iso, 1)) {
    const appts = [...(byDate.get(iso) ?? [])].sort(
      (a, b) =>
        a.startTime.localeCompare(b.startTime) ||
        Number(a.status === "cancelled") - Number(b.status === "cancelled"),
    );
    const closed = !isOpenDayISO(iso, openWeekdays);
    if (closed && appts.length === 0) continue;
    days.push({
      iso,
      label: dayLabel(iso),
      blackout: blackoutOn(iso, blackouts),
      closed,
      appointments: appts,
      active: appts.filter((a) => a.status !== "cancelled").length,
    });
  }
  return days;
}

export interface ListMonth {
  monthIndex: number;
  name: string;
  days: ListDay[];
  active: number;
}

/** Los 12 meses del año, cada uno con sus días. */
export function listYear(
  year: number,
  appointments: readonly Appointment[],
  blackouts: readonly BlackoutPeriod[],
  openWeekdays: readonly Weekday[],
): ListMonth[] {
  return MONTH_NAMES.map((name, m) => {
    const from = `${year}-${String(m + 1).padStart(2, "0")}-01`;
    const to = addDays(
      `${m === 11 ? year + 1 : year}-${String(m === 11 ? 1 : m + 2).padStart(2, "0")}-01`,
      -1,
    );
    const days = listDays(from, to, appointments, blackouts, openWeekdays);
    return { monthIndex: m, name, days, active: days.reduce((n, d) => n + d.active, 0) };
  });
}

/** "1 cita" / "3 citas" */
export function countLabel(n: number): string {
  return `${n} ${n === 1 ? "cita" : "citas"}`;
}
