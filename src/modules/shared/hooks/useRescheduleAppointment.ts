"use client";

import { useRef, useState } from "react";
import { useMutation, useQueryClient, type QueryKey } from "@tanstack/react-query";

import { dayFullMessage, translateAppointmentError } from "../lib/api-errors";
import { appointmentsApi, type AppointmentInput } from "../lib/appointments-api";
import { PartialMoveError, partialMoveMessage } from "../lib/pet-groups";
import { announceVacatedSlot } from "../lib/vacated-slot";
import type { Appointment } from "../types";

interface RescheduleContext {
  previous: [QueryKey, Appointment[] | undefined][];
  /** Las citas antes de moverlas, para saber qué lugares quedaron libres. */
  before: Appointment[];
}

export interface AppointmentMove {
  id: string;
  input: Partial<AppointmentInput>;
  /** Para el mensaje si una del grupo no se pudo mover. */
  petName: string;
}

// Reprogramar por drag-and-drop (HU-2.3) es un PATCH normal — mismo
// mutationFn/motor de validación que useAppointmentForm.ts al editar, pero
// sin formulario: se dispara directo desde el drop del calendario.
//
// Actualización optimista: el tile tiene que moverse apenas se suelta, no
// recién cuando vuelve la respuesta del PATCH — un viaje de ida y vuelta se
// siente como un delay inaceptable para un gesto que el usuario ya ve
// resuelto en pantalla. Se parchea a mano el cache de todas las queries
// ["appointments", ...] (una por rango visible + la de "hoy", ver
// useAgendaData.ts) en vez de esperar el refetch; si el backend rechaza el
// move, se revierte al snapshot tomado antes de mutar. El refetch en
// onSettled sigue corriendo igual, para recoger datos que el cliente no
// puede predecir (p.ej. el auto-flag de "desvío de día fijo").
//
// Mascotas que van juntas: se pueden mover varias citas de una vez (la
// principal y las de su grupo). Salen en orden, una por una — el API valida
// capacidad cita por cita —, y si una falla las anteriores ya quedaron: el
// mensaje lo dice y el refetch muestra el estado real.
export function useRescheduleAppointment() {
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  // Día lleno: no es un error, se pregunta si mover igual (por encima del
  // cupo) y, al confirmar, se repite el mismo movimiento con allowOverCapacity.
  const [dayFull, setDayFull] = useState<string | null>(null);
  const last = useRef<{ moves: AppointmentMove[]; onSettled?: () => void } | null>(null);

  const mutation = useMutation<Appointment[], unknown, AppointmentMove[], RescheduleContext>({
    mutationFn: async (moves) => {
      const done: Appointment[] = [];
      for (const [i, move] of moves.entries()) {
        try {
          done.push(await appointmentsApi.update(move.id, move.input));
        } catch (err) {
          if (i === 0) throw err;
          throw new PartialMoveError(
            moves.slice(0, i).map((m) => m.petName),
            move.petName,
            err,
          );
        }
      }
      return done;
    },
    onMutate: async (moves) => {
      await queryClient.cancelQueries({ queryKey: ["appointments"] });
      const previous = queryClient.getQueriesData<Appointment[]>({ queryKey: ["appointments"] });
      const inputs = new Map(moves.map((m) => [m.id, m.input]));
      // La misma cita puede estar en varias queries (rango visible + "hoy").
      const before = [
        ...new Map(
          previous
            .flatMap(([, data]) => (Array.isArray(data) ? data : []))
            .filter((appt) => inputs.has(appt.id))
            .map((appt) => [appt.id, appt]),
        ).values(),
      ];
      // Bajo ["appointments", …] también está el detalle de una cita (un
      // objeto, no una lista): esas no se tocan, el refetch las pone al día.
      queryClient.setQueriesData<Appointment[]>({ queryKey: ["appointments"] }, (old) =>
        Array.isArray(old)
          ? old.map((appt) => (inputs.has(appt.id) ? { ...appt, ...inputs.get(appt.id) } : appt))
          : old,
      );
      return { previous, before };
    },
    onSuccess: (moved, _vars, context) => {
      // HU-5.2: moverla a otro día deja libre el lugar original.
      for (const appt of moved) {
        const was = context.before.find((b) => b.id === appt.id);
        if (was && was.date !== appt.date) announceVacatedSlot(was);
      }
    },
    onError: (err, _vars, context) => {
      context?.previous.forEach(([queryKey, data]) => {
        queryClient.setQueryData(queryKey, data);
      });
      const full = dayFullMessage(err);
      if (full) setDayFull(full);
      else setError(partialMoveMessage(err, translateAppointmentError));
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ["appointments"] });
    },
  });

  return {
    /** La primera es la que movió el usuario; las demás, las de su grupo. */
    reschedule: (moves: AppointmentMove[], callbacks?: { onSettled?: () => void }) => {
      setError(null);
      setDayFull(null);
      last.current = { moves, onSettled: callbacks?.onSettled };
      mutation.mutate(moves, { onSettled: callbacks?.onSettled });
    },
    submitting: mutation.isPending,
    error,
    clearError: () => setError(null),
    /** Mensaje de "el día ya está lleno", mientras se espera la confirmación. */
    dayFull,
    /** Mueve igual, por encima del cupo (las ya movidas se repiten sin cambios). */
    confirmDayFull: () => {
      const pending = last.current;
      setDayFull(null);
      if (!pending) return;
      const moves = pending.moves.map((m) => ({
        ...m,
        input: { ...m.input, allowOverCapacity: true },
      }));
      mutation.mutate(moves, { onSettled: pending.onSettled });
    },
    cancelDayFull: () => setDayFull(null),
  };
}
