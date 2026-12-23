"use client";

import { useState } from "react";
import type { ReactNode } from "react";

import { AppointmentDetailModal } from "@/modules/shared/components/AppointmentDetailModal";
import { AppointmentForm } from "@/modules/shared/components/AppointmentForm";
import { ErrorModal } from "@/modules/shared/components/ErrorModal";
import { DayFullConfirmModal } from "@/modules/shared/components/DayFullConfirmModal";
import { Modal, ModalHeader } from "@/modules/shared/components/Modal";
import { PawPrintsSpinner } from "@/modules/shared/components/PawPrintsSpinner";
import { WalkingDogLoader } from "@/modules/shared/components/WalkingDogLoader";
import { WarningIcon } from "@/modules/shared/components/WarningIcon";
import { addDays, formatDateLong, toISODate } from "@/modules/shared/lib/date-utils";
import { useServices } from "@/modules/shared/hooks/useServices";
import { usePetGroups } from "@/modules/shared/hooks/usePetGroups";
import { useRescheduleAppointment } from "@/modules/shared/hooks/useRescheduleAppointment";
import {
  companionAppointments,
  joinNames,
  memberName,
  shiftedStart,
} from "@/modules/shared/lib/pet-groups";
import type { Appointment } from "@/modules/shared/types";

import { GenerateYearModal } from "./GenerateYearModal";
import { RescheduleAgendaModal } from "./RescheduleAgendaModal";
import { DEFAULT_OPEN_WEEKDAYS } from "@/modules/shared/lib/open-days";
import type { WaitingEntry } from "@/modules/shared/lib/waiting-list-api";
import { RbcCalendar, type PendingMove } from "./RbcCalendar";
import { TodayAgendaPanel } from "./TodayAgendaPanel";
import { WaitingListPanel } from "./WaitingListPanel";
import { YearGrid } from "./CalendarGrids";
import { AgendaDayList, AgendaYearList } from "./AgendaList";
import { listDays, listYear } from "./lib/agenda-list";
import { VIEW_TABS, useAgendaView } from "./hooks/useAgendaView";
import { useAgendaData } from "./hooks/useAgendaData";
import { useGenerateYear } from "./hooks/useGenerateYear";
import { useRescheduleAgenda } from "./hooks/useRescheduleAgenda";

// Puerto de la pantalla Agenda (screen-header + agenda-toolbar +
// #calendar-root) de docs/prototype/prototype.html + renderAgenda() de
// app.js — Día/Semana/Mes ahora corren sobre react-big-calendar (ver
// RbcCalendar.tsx) contra datos reales, con drag-and-drop (HU-2.3) vía el
// addon oficial de la librería; Año sigue siendo el grid custom, con
// contador por día + drill-down (HU-2.1).
export function AgendaView() {
  const {
    view,
    setView,
    layout,
    setLayout,
    label,
    anchor,
    anchorDate,
    weekDays,
    openAppointmentId,
    openAppointment,
    closeAppointment,
    shift,
    goToToday,
    gotoMonth,
    gotoDay,
  } = useAgendaView();

  const {
    appointments,
    petsById,
    blackoutPeriods,
    shopConfig,
    todayAppointments,
    todayLoading,
    loading,
    error,
    refetch,
  } = useAgendaData(view, anchor, anchorDate, weekDays);

  const generateYear = useGenerateYear();
  const rescheduleAgenda = useRescheduleAgenda();
  const { servicesById } = useServices();
  const openWeekdays = shopConfig?.openWeekdays ?? DEFAULT_OPEN_WEEKDAYS;

  const [formState, setFormState] = useState<
    | { mode: "create"; presetDate: string }
    | { mode: "edit"; appointment: Appointment }
    | { mode: "waiting"; entry: WaitingEntry }
    | null
  >(null);

  const {
    reschedule,
    submitting: rescheduling,
    error: rescheduleError,
    clearError: clearRescheduleError,
    dayFull: rescheduleDayFull,
    confirmDayFull: confirmRescheduleDayFull,
    cancelDayFull: cancelRescheduleDayFull,
  } = useRescheduleAppointment();

  // Confirmación explícita antes de reprogramar por drag-and-drop, a pedido:
  // el tile se mueve al toque al soltar (pendingMove, ver RbcCalendar.tsx),
  // pero el PATCH no sale hasta que el usuario confirma acá — así el punto
  // en el que "esto ya se guardó" queda inequívoco.
  const [pendingMove, setPendingMove] = useState<PendingMove | null>(null);

  // Mascotas que van juntas: al mover una, se ofrece mover también las citas
  // de su grupo de ese mismo día (marcado por defecto), a la misma distancia.
  const { byPetId } = usePetGroups();
  const [moveCompanions, setMoveCompanions] = useState(true);
  const movingAppt = pendingMove
    ? appointments.find((a) => a.id === pendingMove.appointmentId)
    : undefined;
  const companions = movingAppt ? companionAppointments(movingAppt, byPetId, appointments) : [];
  const companionNames = joinNames(companions.map((c) => memberName(c.petId, byPetId)));

  let grid: ReactNode;
  if (loading) {
    grid = <WalkingDogLoader />;
  } else if (error) {
    grid = (
      <div className="empty-state">
        <span className="empty-state-icon">
          <WarningIcon size={32} />
        </span>
        No se pudieron cargar las citas.
        <div className="mt-2">
          <button className="btn btn-secondary btn-sm" onClick={refetch}>
            Reintentar
          </button>
        </div>
      </div>
    );
  } else if (layout === "list" && view === "year") {
    grid = (
      <AgendaYearList
        months={listYear(anchorDate.getFullYear(), appointments, blackoutPeriods, openWeekdays)}
        year={anchorDate.getFullYear()}
        petsById={petsById}
        onGotoMonth={gotoMonth}
        onGotoDay={gotoDay}
      />
    );
  } else if (layout === "list") {
    // Mes: solo los días del mes (la grilla trae también los bordes de las
    // semanas vecinas). Semana: lunes a domingo.
    const from = weekDays
      ? weekDays[0]
      : toISODate(new Date(anchorDate.getFullYear(), anchorDate.getMonth(), 1));
    const to = weekDays
      ? weekDays[6]
      : addDays(toISODate(new Date(anchorDate.getFullYear(), anchorDate.getMonth() + 1, 1)), -1);
    grid = (
      <AgendaDayList
        days={listDays(from, to, appointments, blackoutPeriods, openWeekdays)}
        petsById={petsById}
        servicesById={servicesById}
        onOpenAppointment={openAppointment}
        onGotoDay={gotoDay}
      />
    );
  } else if (view === "year") {
    grid = (
      <YearGrid
        appointments={appointments}
        blackoutPeriods={blackoutPeriods}
        year={anchorDate.getFullYear()}
        onGotoMonth={gotoMonth}
        onGotoDay={gotoDay}
      />
    );
  } else {
    // El calendario se muestra siempre (incluso sin citas) para que el
    // rayado de blackout sea visible — un día bloqueado normalmente no
    // tiene ninguna cita, así que ocultar el grid entero en ese caso
    // escondía justo lo que se quiere resaltar. El aviso de "sin citas" va
    // como nota arriba, no reemplaza el grid.
    grid = (
      <>
        {appointments.length === 0 ? (
          <div className="empty-state empty-state-compact">
            No hay citas{" "}
            {view === "day" ? "este día" : view === "week" ? "esta semana" : "este mes"}.
          </div>
        ) : null}
        <RbcCalendar
          view={view}
          date={anchorDate}
          appointments={appointments}
          petsById={petsById}
          blackoutPeriods={blackoutPeriods}
          openWeekdays={openWeekdays}
          openTime={shopConfig?.openTime}
          closeTime={shopConfig?.closeTime}
          onOpenAppointment={openAppointment}
          pendingMove={pendingMove}
          onDropPending={(move) => {
            setMoveCompanions(true);
            setPendingMove(move);
          }}
          onDrillDown={(d) => gotoDay(toISODate(d))}
        />
      </>
    );
  }

  return (
    <section className="screen" data-screen="agenda">
      <div className="screen-header">
        <h1 className="text-h1">Agenda</h1>
        <div className="inline-actions">
          {/* El año real lo decide el servidor (zona de Costa Rica); esto es solo la etiqueta. */}
          <button className="btn btn-secondary" onClick={generateYear.start}>
            Programar agenda {new Date().getFullYear() + 1}
          </button>
          <button className="btn btn-secondary" onClick={rescheduleAgenda.start}>
            Re-programar agenda
          </button>
          <button
            className="btn btn-primary"
            onClick={() => setFormState({ mode: "create", presetDate: anchor })}
          >
            + Nueva cita
          </button>
        </div>
      </div>

      <div className="agenda-toolbar">
        <div className="agenda-toolbar-views">
          <div className="view-tabs">
            {VIEW_TABS.map((t) => (
              <button
                key={t.view}
                className={`view-tab ${view === t.view ? "is-active" : ""}`}
                onClick={() => setView(t.view)}
              >
                {t.label}
              </button>
            ))}
          </div>
          {view !== "day" ? (
            <div className="view-tabs" role="group" aria-label="Forma de ver las citas">
              {(
                [
                  ["calendar", "Calendario"],
                  ["list", "Lista"],
                ] as const
              ).map(([value, text]) => (
                <button
                  key={value}
                  className={`view-tab ${layout === value ? "is-active" : ""}`}
                  aria-pressed={layout === value}
                  onClick={() => setLayout(value)}
                >
                  {text}
                </button>
              ))}
            </div>
          ) : null}
        </div>
        <div className="agenda-nav">
          <button
            className="btn btn-ghost btn-icon"
            aria-label="Anterior"
            onClick={() => shift(-1)}
          >
            ‹
          </button>
          <span className="agenda-current-label">{label}</span>
          <button
            className="btn btn-ghost btn-icon"
            aria-label="Siguiente"
            onClick={() => shift(1)}
          >
            ›
          </button>
          <button className="btn btn-secondary btn-sm" onClick={goToToday}>
            Hoy
          </button>
        </div>
      </div>

      <div className="agenda-with-today-panel">
        <div className="calendar-root">{grid}</div>
        <div className="agenda-side">
          <TodayAgendaPanel
            appointments={todayAppointments}
            petsById={petsById}
            loading={todayLoading}
            onOpenAppointment={openAppointment}
          />
          <WaitingListPanel onSchedule={(entry) => setFormState({ mode: "waiting", entry })} />
        </div>
      </div>

      {openAppointmentId ? (
        <AppointmentDetailModal
          appointmentId={openAppointmentId}
          onClose={closeAppointment}
          onEdit={(appt) => {
            closeAppointment();
            setFormState({ mode: "edit", appointment: appt });
          }}
        />
      ) : null}

      {formState ? (
        <AppointmentForm
          appointment={formState.mode === "edit" ? formState.appointment : null}
          presetDate={formState.mode === "create" ? formState.presetDate : undefined}
          presetPetId={formState.mode === "waiting" ? formState.entry.petId : undefined}
          waitingEntryId={formState.mode === "waiting" ? formState.entry.id : undefined}
          onClose={() => setFormState(null)}
        />
      ) : null}

      {pendingMove ? (
        <Modal onClose={() => setPendingMove(null)} blocking>
          <ModalHeader title="Confirmar reprogramación" />
          <p className="modal-body-text">
            ¿Mover la cita de <strong>{pendingMove.petName}</strong> a{" "}
            {formatDateLong(pendingMove.date)} a las {pendingMove.startTime}?
          </p>
          {companions.length > 0 ? (
            <label className="checkbox-field">
              <input
                type="checkbox"
                checked={moveCompanions}
                onChange={(e) => setMoveCompanions(e.target.checked)}
                disabled={rescheduling}
              />
              Mover también {companions.length === 1 ? "la cita" : "las citas"} de {companionNames}{" "}
              (van juntas), a continuación
            </label>
          ) : null}
          <div className="modal-actions">
            <button
              className="btn btn-ghost"
              onClick={() => setPendingMove(null)}
              disabled={rescheduling}
            >
              Cancelar
            </button>
            <button
              className="btn btn-primary"
              disabled={rescheduling}
              onClick={() => {
                // El modal se queda abierto (con feedback de "Guardando…")
                // hasta que el PATCH efectivamente vuelve — recién ahí, en
                // onSettled, se limpia pendingMove. Si el backend rechaza el
                // move, useRescheduleAppointment ya revirtió el cache y
                // rescheduleError muestra el ErrorModal de abajo.
                const main = {
                  id: pendingMove.appointmentId,
                  input: { date: pendingMove.date, startTime: pendingMove.startTime },
                  petName: pendingMove.petName,
                };
                const others =
                  moveCompanions && movingAppt
                    ? companions.map((c) => ({
                        id: c.id,
                        input: {
                          date: pendingMove.date,
                          startTime: shiftedStart(
                            c.startTime,
                            movingAppt.startTime,
                            pendingMove.startTime,
                          ),
                        },
                        petName: memberName(c.petId, byPetId),
                      }))
                    : [];
                reschedule([main, ...others], { onSettled: () => setPendingMove(null) });
              }}
            >
              {rescheduling ? <PawPrintsSpinner /> : "Confirmar"}
            </button>
          </div>
        </Modal>
      ) : null}

      {generateYear.open ? <GenerateYearModal g={generateYear} /> : null}
      {rescheduleAgenda.open ? <RescheduleAgendaModal r={rescheduleAgenda} /> : null}

      {rescheduleDayFull ? (
        <DayFullConfirmModal
          message={rescheduleDayFull}
          submitting={rescheduling}
          onConfirm={confirmRescheduleDayFull}
          onCancel={cancelRescheduleDayFull}
        />
      ) : null}

      {rescheduleError ? (
        <ErrorModal
          title="No se pudo reprogramar"
          message={rescheduleError}
          onClose={clearRescheduleError}
        />
      ) : null}
    </section>
  );
}
