import type { Appointment, BlackoutPeriod } from "@/modules/shared/types";

import { useYearGrid } from "./hooks/useCalendarGrids";

// Mapa de calor de la vista Año: el tono de terracota sube con la cantidad
// de citas del día (1, 2, 3 o más) en vez de un contador encima del número.
function heatLevel(count: number): string {
  if (count <= 0) return "";
  return `heat-${Math.min(count, 3)}`;
}

// Puerto de renderYear() — Día/Semana/Mes ahora los resuelve RbcCalendar.tsx
// (react-big-calendar); esta sigue siendo la única vista con grid CSS
// custom, ya que la librería no soporta año nativo.
export function YearGrid({
  appointments,
  blackoutPeriods,
  year,
  onGotoMonth,
  onGotoDay,
}: {
  appointments: Appointment[];
  blackoutPeriods: BlackoutPeriod[];
  year: number;
  onGotoMonth: (monthIndex: number) => void;
  onGotoDay: (iso: string) => void;
}) {
  const { months } = useYearGrid(appointments, blackoutPeriods, year);

  return (
    <div className="cal-year-grid">
      {months.map((month) => (
        <div
          className="cal-year-month"
          key={month.monthIndex}
          onClick={() => onGotoMonth(month.monthIndex)}
          role="button"
          tabIndex={0}
        >
          <div className="cal-year-month-title">{month.name}</div>
          <div className="cal-year-mini-grid">
            {month.miniDays.map((day, i) =>
              day === null ? (
                <div className="cal-year-mini-day" key={i} />
              ) : (
                <div
                  className={`cal-year-mini-day ${day.count > 0 ? "has-appt" : ""} ${heatLevel(day.count)} ${day.blackout ? "is-blackout" : ""}`}
                  key={day.iso}
                  role="button"
                  tabIndex={0}
                  title={
                    day.count > 0 ? `${day.count} ${day.count === 1 ? "cita" : "citas"}` : undefined
                  }
                  onClick={(e) => {
                    e.stopPropagation();
                    onGotoDay(day.iso);
                  }}
                >
                  {day.dayNum}
                </div>
              ),
            )}
          </div>
        </div>
      ))}
      <div className="cal-year-legend" aria-hidden="true">
        Citas por día
        <span className="cal-year-mini-day heat-1">1</span>
        <span className="cal-year-mini-day heat-2">2</span>
        <span className="cal-year-mini-day heat-3">3+</span>
      </div>
    </div>
  );
}
