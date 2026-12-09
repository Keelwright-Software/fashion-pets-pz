"use client";

import { SizeBadge } from "@/modules/shared/components/Badge";
import { CloseIcon } from "@/modules/shared/components/CloseIcon";
import { WalkingDogLoader } from "@/modules/shared/components/WalkingDogLoader";
import { formatDateShort } from "@/modules/shared/lib/date-utils";
import { DAY_LABEL, SIZE_LABEL } from "@/modules/shared/lib/labels";
import type { MonthBookingPet } from "@/modules/shared/lib/month-booking-api";
import type { PetSize } from "@/modules/shared/types";

import { useMonthBooking } from "./hooks/useMonthBooking";
import { DatePicker } from "@/modules/shared/components/DatePicker";

// Agendado semiautomático: el Admin elige el año, ve a qué mascotas les toca,
// les pone fecha(s) y servicio, y agenda todo junto. La hora la calcula el
// servidor; las que no pasan las reglas quedan marcadas con su motivo.
export function MonthBookingView() {
  const v = useMonthBooking();

  return (
    <section className="screen" data-screen="month-booking">
      <div className="screen-header">
        <h1 className="text-h1">Agendar por año</h1>
        <div className="month-nav">
          <button
            className="btn btn-secondary btn-sm"
            onClick={() => v.changeYear(-1)}
            aria-label="Año anterior"
          >
            ‹
          </button>
          <span className="text-h3 month-nav-label">{v.year}</span>
          <button
            className="btn btn-secondary btn-sm"
            onClick={() => v.changeYear(1)}
            aria-label="Año siguiente"
          >
            ›
          </button>
        </div>
      </div>

      <p className="text-small month-booking-intro">
        Elegí las fechas de cada mascota. La hora se asigna sola, detrás de la última cita del día.
      </p>

      {v.loading ? (
        <WalkingDogLoader />
      ) : v.loadError ? (
        <div className="empty-state" role="alert">
          No se pudieron cargar las mascotas.{" "}
          <button className="btn btn-text btn-sm" onClick={v.reload}>
            Reintentar
          </button>
        </div>
      ) : (
        <>
          <div className="field month-booking-search">
            <label htmlFor="mb-search">Buscar o agregar mascota</label>
            <input
              id="mb-search"
              type="search"
              autoComplete="off"
              placeholder="Nombre de la mascota o del dueño"
              value={v.search}
              onChange={(e) => v.setSearch(e.target.value)}
            />
          </div>

          {v.pets.length > 0 ? (
            <div className="data-table month-booking-list">
              {v.pets.map((pet) => (
                <PetRow key={pet.petId} pet={pet} v={v} />
              ))}
            </div>
          ) : v.listedCount === 0 && !v.search ? (
            <div className="empty-state">
              A ninguna mascota le toca grooming este año. Buscá una para agregarla.
            </div>
          ) : !v.canSearchToAdd ? (
            <div className="empty-state">Ninguna mascota de la lista coincide.</div>
          ) : null}

          {v.canSearchToAdd ? (
            <div className="month-booking-addable" aria-live="polite">
              <span className="text-small">Agregar a este año</span>
              {v.addable.length === 0 ? (
                <span className="text-small">
                  {v.pets.length > 0
                    ? "No hay otras mascotas con ese nombre."
                    : "Ninguna mascota coincide."}
                </span>
              ) : (
                v.addable.map((pet) => (
                  <div className="blackout-item" key={pet.petId}>
                    <span>
                      <strong>{pet.petName}</strong>{" "}
                      <span className="text-small">
                        {pet.ownerName} · {dueLabel(pet, v.minDate)}
                      </span>
                    </span>
                    <button className="btn btn-secondary btn-sm" onClick={() => v.addPet(pet)}>
                      Agregar
                    </button>
                  </div>
                ))
              )}
            </div>
          ) : null}
        </>
      )}

      <div className="month-booking-footer">
        {v.outcome ? (
          <p
            className={`text-small ${v.outcome.failed ? "text-danger" : ""}`}
            role={v.outcome.failed ? "alert" : "status"}
          >
            {v.outcome.created === 1
              ? "Se agendó 1 cita"
              : `Se agendaron ${v.outcome.created} citas`}
            {v.outcome.failed
              ? `. ${v.outcome.failed === 1 ? "1 no se pudo agendar" : `${v.outcome.failed} no se pudieron agendar`}: el motivo está marcado en rojo.`
              : "."}
          </p>
        ) : null}
        {v.submitError ? (
          <p className="text-small text-danger" role="alert">
            {v.submitError}
          </p>
        ) : null}
        <button
          className={`btn btn-primary ${v.submitting ? "btn-loading" : ""}`}
          disabled={v.readyCount === 0 || v.submitting}
          onClick={v.submit}
        >
          {v.readyCount === 1 ? "Agendar 1 cita" : `Agendar ${v.readyCount} citas`}
        </button>
      </div>
    </section>
  );
}

function PetRow({ pet, v }: { pet: MonthBookingPet; v: ReturnType<typeof useMonthBooking> }) {
  const entries = v.entriesFor(pet.petId);
  return (
    <div className="data-row month-booking-row">
      <div className="data-row-main">
        <strong>{pet.petName}</strong>
        <span className="text-small">{pet.ownerName}</span>
      </div>
      <div className="data-row-meta">
        {pet.size in SIZE_LABEL ? <SizeBadge size={pet.size as PetSize} /> : null}
        {pet.fixedVisitDay ? (
          <span className="text-small">Día fijo: {DAY_LABEL[pet.fixedVisitDay].toLowerCase()}</span>
        ) : null}
        <span className="text-small">{dueLabel(pet, v.minDate)}</span>
        {pet.scheduledDates.length > 0 ? (
          <span className="text-small">{scheduledLabel(pet.scheduledDates)}</span>
        ) : null}
      </div>

      <div className="month-booking-entries">
        {entries.map((entry) => {
          const warning = v.warningFor(entry, pet);
          const state = entry.error ? "has-error" : warning ? "has-warning" : "";
          return (
            <div className={`field-row month-booking-entry ${state}`} key={entry.key}>
              <div className={`field month-booking-date ${state}`}>
                <label htmlFor={`mb-date-${entry.key}`}>Fecha</label>
                <DatePicker
                  id={`mb-date-${entry.key}`}
                  value={entry.date}
                  min={v.minDate}
                  max={v.maxDate}
                  isDisabled={v.isClosedDay}
                  invalid={Boolean(entry.error)}
                  onChange={(date) => v.updateEntry(entry.key, { date })}
                />
              </div>
              <div className="field month-booking-service">
                <label htmlFor={`mb-service-${entry.key}`}>Servicio</label>
                <select
                  id={`mb-service-${entry.key}`}
                  value={entry.serviceId}
                  onChange={(e) => v.updateEntry(entry.key, { serviceId: e.target.value })}
                >
                  <option value="">Grooming completo</option>
                  {v.services.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <button
                className="btn btn-icon btn-ghost"
                onClick={() => v.removeEntry(entry.key)}
                aria-label="Quitar fecha"
              >
                <CloseIcon size={16} />
              </button>
              {entry.error ? (
                <span className="error-msg month-booking-msg" role="alert">
                  {entry.error}
                </span>
              ) : warning ? (
                <span className="hint-warning month-booking-msg">{warning}</span>
              ) : null}
            </div>
          );
        })}
        <button className="btn btn-text btn-sm month-booking-add" onClick={() => v.addEntry(pet)}>
          + Agregar fecha
        </button>
      </div>
    </div>
  );
}

/** En el año puede tener muchas: hasta 3 se listan; si no, cuántas y la última. */
function scheduledLabel(dates: readonly string[]): string {
  if (dates.length <= 3) return `Ya agendada: ${dates.map(formatDateShort).join(", ")}`;
  return `Ya tiene ${dates.length} citas este año, la última el ${formatDateShort(dates[dates.length - 1])}`;
}

function dueLabel(pet: MonthBookingPet, today: string): string {
  if (!pet.dueDate) return "Sin frecuencia o sin historial";
  if (pet.dueDate < today) return `Atrasada desde el ${formatDateShort(pet.dueDate)}`;
  return `Le toca el ${formatDateShort(pet.dueDate)}`;
}
