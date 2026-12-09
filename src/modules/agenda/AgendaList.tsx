"use client";

import { StatusBadge } from "@/modules/shared/components/Badge";
import { WarningIcon } from "@/modules/shared/components/WarningIcon";
import { WEEKDAY_SHORT, fromISODate } from "@/modules/shared/lib/date-utils";
import { serviceNameOf } from "@/modules/shared/lib/service-catalog";
import type { Appointment, Pet, Service } from "@/modules/shared/types";

import { countLabel, type ListDay, type ListMonth } from "./lib/agenda-list";

const MAX_NAMES = 6;

function DayStatus({ day }: { day: ListDay }) {
  if (day.blackout !== null) {
    return (
      <span className="agenda-list-note">Bloqueado{day.blackout ? ` · ${day.blackout}` : ""}</span>
    );
  }
  if (day.active === 0) return <span className="agenda-list-note">Sin citas</span>;
  return <span className="agenda-list-count">{countLabel(day.active)}</span>;
}

function AppointmentRow({
  appt,
  pet,
  service,
  onOpen,
}: {
  appt: Appointment;
  pet: Pet | undefined;
  service: string;
  onOpen: (id: string) => void;
}) {
  const classes = ["agenda-list-row"];
  if (appt.serviceType === "quick_service") classes.push("is-quick");
  if (appt.status === "cancelled") classes.push("is-cancelled");
  return (
    <li>
      <button type="button" className={classes.join(" ")} onClick={() => onOpen(appt.id)}>
        <span className="agenda-list-time">{appt.startTime}</span>
        <span className="agenda-list-pet">
          {pet?.name ?? "Mascota"}
          {pet?.ownerName ? <span className="agenda-list-owner"> · {pet.ownerName}</span> : null}
        </span>
        <span className="agenda-list-service">
          {service} · {appt.durationMinutes} min
        </span>
        <span className="agenda-list-flags">
          {appt.flaggedReason ? (
            <span className="agenda-list-flag" title={appt.flaggedReason}>
              <WarningIcon size={14} />
            </span>
          ) : null}
          {appt.status !== "scheduled" ? <StatusBadge status={appt.status} /> : null}
        </span>
      </button>
    </li>
  );
}

/** Semana y Mes: los días uno debajo del otro, con una fila por cita. */
export function AgendaDayList({
  days,
  petsById,
  servicesById,
  onOpenAppointment,
  onGotoDay,
}: {
  days: ListDay[];
  petsById: Map<string, Pet>;
  servicesById: ReadonlyMap<string, Service>;
  onOpenAppointment: (id: string) => void;
  onGotoDay: (iso: string) => void;
}) {
  return (
    <div className="agenda-list">
      {days.map((day) => (
        <section
          key={day.iso}
          className={`agenda-list-day ${day.blackout !== null ? "is-blackout" : ""}`}
          aria-label={day.label}
        >
          <header className="agenda-list-day-header">
            <button
              type="button"
              className="agenda-list-day-title"
              onClick={() => onGotoDay(day.iso)}
            >
              {day.label}
            </button>
            <DayStatus day={day} />
          </header>
          {day.appointments.length > 0 ? (
            <ul className="agenda-list-rows">
              {day.appointments.map((a) => (
                <AppointmentRow
                  key={a.id}
                  appt={a}
                  pet={petsById.get(a.petId)}
                  service={serviceNameOf(a, servicesById)}
                  onOpen={onOpenAppointment}
                />
              ))}
            </ul>
          ) : null}
        </section>
      ))}
    </div>
  );
}

/** Año: los meses uno debajo del otro, con una fila por día. */
export function AgendaYearList({
  months,
  year,
  petsById,
  onGotoMonth,
  onGotoDay,
}: {
  months: ListMonth[];
  year: number;
  petsById: Map<string, Pet>;
  onGotoMonth: (monthIndex: number) => void;
  onGotoDay: (iso: string) => void;
}) {
  return (
    <div className="agenda-list">
      {months.map((month) => (
        <section key={month.monthIndex} className="agenda-list-month" aria-label={month.name}>
          <header className="agenda-list-day-header">
            <button
              type="button"
              className="agenda-list-month-title"
              onClick={() => onGotoMonth(month.monthIndex)}
            >
              {month.name} {year}
            </button>
            <span className="agenda-list-count">{countLabel(month.active)}</span>
          </header>
          <ul className="agenda-list-rows">
            {month.days.map((day) => {
              const names = day.appointments
                .filter((a) => a.status !== "cancelled")
                .map((a) => petsById.get(a.petId)?.name ?? "Mascota");
              const d = fromISODate(day.iso);
              return (
                <li key={day.iso}>
                  <button
                    type="button"
                    className={`agenda-list-row agenda-list-year-row ${day.blackout !== null ? "is-blackout" : day.active === 0 ? "is-empty" : ""}`}
                    onClick={() => onGotoDay(day.iso)}
                  >
                    <span className="agenda-list-time">
                      {WEEKDAY_SHORT[d.getDay()]} {d.getDate()}
                    </span>
                    <DayStatus day={day} />
                    <span className="agenda-list-names">
                      {names.slice(0, MAX_NAMES).join(", ")}
                      {names.length > MAX_NAMES ? ` y ${names.length - MAX_NAMES} más` : ""}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
