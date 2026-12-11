"use client";

import { useMemo } from "react";
import { Calendar, dateFnsLocalizer, type View } from "react-big-calendar";
import withDragAndDrop, {
  type EventInteractionArgs,
} from "react-big-calendar/lib/addons/dragAndDrop";
import { format, getDay, parse, startOfWeek } from "date-fns";
import { es } from "date-fns/locale";
import "react-big-calendar/lib/css/react-big-calendar.css";
import "react-big-calendar/lib/addons/dragAndDrop/styles.css";

import { isDateBlackedOut, timeOfDay, toISODate } from "@/modules/shared/lib/date-utils";
import { isOpenDayISO } from "@/modules/shared/lib/open-days";
import type { Appointment, BlackoutPeriod, Pet, Weekday } from "@/modules/shared/types";

import { appointmentTileClasses, useAppointmentTile } from "./hooks/useAppointmentTile";

// Wrapper de react-big-calendar para Día/Semana/Mes (la vista Año sigue
// siendo el grid custom de CalendarGrids.tsx — react-big-calendar no la
// soporta nativo, ver docs/ui-spec.md). El toolbar propio de RBC va
// deshabilitado: la navegación (prev/next/"Hoy"/tabs) la maneja el
// agenda-toolbar existente en AgendaView.tsx, este componente es 100%
// controlado por props (view/date).
//
// El addon oficial de drag-and-drop (withDragAndDrop) no depende de
// react-dnd ni de ninguna librería externa — EventWrapper conecta
// onMouseDown y onTouchStart al mismo handler, así que mouse y touch ya
// vienen resueltos sin agregar dnd-kit (verificado contra el código
// instalado, node_modules/react-big-calendar/lib/addons/dragAndDrop).
const DnDCalendar = withDragAndDrop<RbcEvent>(Calendar);

const localizer = dateFnsLocalizer({
  format,
  parse,
  startOfWeek: () => startOfWeek(new Date(), { weekStartsOn: 1 }),
  getDay,
  locales: { es },
});

export interface RbcEvent {
  id: string;
  title: string;
  start: Date;
  end: Date;
  resource: { appt: Appointment; pet: Pet };
}

function EventContent({ event }: { event: RbcEvent }) {
  const { appt, pet } = event.resource;
  const { cancelledSuffix } = useAppointmentTile(appt, pet, () => {});
  return (
    <>
      <span className="appt-time">{appt.startTime}</span>
      {pet.name}
      {cancelledSuffix}
    </>
  );
}

function makeEventPropGetter(openWeekdays: readonly Weekday[]) {
  return (event: RbcEvent) => ({
    className: appointmentTileClasses(event.resource.appt, openWeekdays).join(" "),
  });
}

// dayPropGetter cubre tanto la celda de Mes como la columna de fondo de
// Día/Semana en el time-grid — un solo prop resalta blackout en las 3
// vistas. Mismo patrón visual (rayado) que ya usaba .cal-cell.is-blackout
// en el grid custom viejo y .cal-year-mini-day.is-blackout en Año.
// Los días que no se atiende (p. ej. domingo) llevan el mismo rayado.
function makeDayPropGetter(blackoutPeriods: BlackoutPeriod[], openWeekdays: readonly Weekday[]) {
  return (date: Date) => {
    const iso = toISODate(date);
    if (isDateBlackedOut(iso, blackoutPeriods) || !isOpenDayISO(iso, openWeekdays)) {
      return { className: "is-blackout" };
    }
    return {};
  };
}

function toDateTime(date: string, time: string): Date {
  return new Date(`${date}T${time}`);
}

const toMinutes = (time: string) => {
  const [h = 0, m = 0] = time.split(":").map(Number);
  return h * 60 + m;
};

/** Hora del día (solo cuenta la hora) para `min`/`max` del calendario. */
const atMinutes = (minutes: number) => new Date(1970, 0, 1, Math.floor(minutes / 60), minutes % 60);

/**
 * Desde la hora en punto de apertura (o de la primera cita, si es antes)
 * hasta la de cierre (o el fin de la última cita, si es después).
 */
export function visibleHours(
  events: readonly RbcEvent[],
  openTime: string | undefined,
  closeTime: string | undefined,
): [Date, Date] {
  let from = openTime ? toMinutes(openTime) : 0;
  let to = closeTime ? toMinutes(closeTime) : 24 * 60;
  for (const e of events) {
    from = Math.min(from, e.start.getHours() * 60 + e.start.getMinutes());
    const sameDay = e.end.toDateString() === e.start.toDateString();
    to = Math.max(to, sameDay ? e.end.getHours() * 60 + e.end.getMinutes() : 24 * 60);
  }
  from = Math.floor(from / 60) * 60;
  to = Math.min(24 * 60 - 1, Math.ceil(to / 60) * 60);
  return [atMinutes(from), atMinutes(to)];
}

// Cita recién soltada, todavía sin confirmar por el usuario — ver comentario
// sobre pendingMove más abajo.
export interface PendingMove {
  appointmentId: string;
  petName: string;
  date: string;
  startTime: string;
}

interface RbcCalendarProps {
  view: "day" | "week" | "month";
  date: Date;
  appointments: Appointment[];
  petsById: Map<string, Pet>;
  blackoutPeriods: BlackoutPeriod[];
  openWeekdays: readonly Weekday[];
  /** Horario de la tienda ("08:00"): Día y Semana muestran solo esas horas. */
  openTime?: string;
  closeTime?: string;
  onOpenAppointment: (id: string) => void;
  pendingMove: PendingMove | null;
  onDropPending: (move: PendingMove) => void;
  onDrillDown: (date: Date) => void;
}

export function RbcCalendar({
  view,
  date,
  appointments,
  petsById,
  blackoutPeriods,
  openWeekdays,
  openTime,
  closeTime,
  onOpenAppointment,
  pendingMove,
  onDropPending,
  onDrillDown,
}: RbcCalendarProps) {
  const dayPropGetter = useMemo(
    () => makeDayPropGetter(blackoutPeriods, openWeekdays),
    [blackoutPeriods, openWeekdays],
  );
  const eventPropGetter = useMemo(() => makeEventPropGetter(openWeekdays), [openWeekdays]);
  // Al arrastrar, el tile se mueve al toque (esta lista ya sale con la fecha/
  // hora nueva) pero todavía no se manda ningún PATCH — eso queda para
  // cuando el usuario confirma en el modal que AgendaView abre al recibir
  // onDropPending. `pendingMove` es puramente local a esta pantalla (no toca
  // el cache de React Query); si el usuario cancela, alcanza con que
  // AgendaView lo limpie para que el tile vuelva solo a su lugar.
  const events = useMemo<RbcEvent[]>(() => {
    const result: RbcEvent[] = [];
    for (const appt of appointments) {
      const pet = petsById.get(appt.petId);
      if (!pet) continue; // pet borrado: no se pinta un tile roto en el grid
      const effective =
        pendingMove?.appointmentId === appt.id
          ? { ...appt, date: pendingMove.date, startTime: pendingMove.startTime }
          : appt;
      const start = toDateTime(effective.date, effective.startTime);
      result.push({
        id: appt.id,
        title: pet.name,
        start,
        end: new Date(start.getTime() + effective.durationMinutes * 60_000),
        resource: { appt: effective, pet },
      });
    }
    return result;
  }, [appointments, petsById, pendingMove]);

  // Día y Semana muestran el horario de la tienda (más alto cada turno), pero
  // nunca esconden una cita cargada fuera de horario.
  const [min, max] = useMemo(
    () => visibleHours(events, openTime, closeTime),
    [events, openTime, closeTime],
  );

  function handleEventDrop({ event, start }: EventInteractionArgs<RbcEvent>) {
    const startDate = new Date(start);
    onDropPending({
      appointmentId: event.id,
      petName: event.resource.pet.name,
      date: toISODate(startDate),
      startTime: timeOfDay(startDate),
    });
  }

  // Solo citas activas se pueden arrastrar (refuerza en la UI la misma
  // guardia que AppointmentsService.update() aplica del lado del backend),
  // y mientras haya un move sin confirmar se bloquea un segundo drag para no
  // encimar dos confirmaciones pendientes.
  function draggableAccessor(event: RbcEvent) {
    return !pendingMove && event.resource.appt.status === "scheduled";
  }

  return (
    <DnDCalendar
      localizer={localizer}
      culture="es"
      messages={{ showMore: (count: number) => `+${count} más` }}
      events={events}
      view={view as View}
      views={["day", "week", "month"]}
      date={date}
      toolbar={false}
      onSelectEvent={(event) => onOpenAppointment((event as RbcEvent).id)}
      eventPropGetter={(event) => eventPropGetter(event as RbcEvent)}
      dayPropGetter={dayPropGetter}
      components={{ event: EventContent }}
      // Varias citas a la misma hora van una al lado de la otra, sin taparse
      // (con "overlap", el default, se montaban como cartas: 2026-12-10).
      dayLayoutAlgorithm="no-overlap"
      tooltipAccessor={(event) =>
        `${(event as RbcEvent).resource.appt.startTime} ${(event as RbcEvent).title}`
      }
      min={min}
      max={max}
      style={{ height: 640 }}
      draggableAccessor={draggableAccessor}
      resizable={false}
      onEventDrop={handleEventDrop}
      onDrillDown={(drillDate) => onDrillDown(drillDate)}
    />
  );
}
