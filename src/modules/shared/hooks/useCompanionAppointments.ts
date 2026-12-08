"use client";

import { useQuery } from "@tanstack/react-query";

import { appointmentsApi } from "../lib/appointments-api";
import { companionAppointments, companionsOf, joinNames, memberName } from "../lib/pet-groups";
import type { Appointment } from "../types";
import { usePetGroups } from "./usePetGroups";

// Mascotas que van juntas: con quién va la mascota de `appt` y qué citas
// activas tienen sus compañeras ese mismo día (las que se ofrece mover o
// cancelar junto con ella). Lo usan el detalle y el formulario de cita.
export function useCompanionAppointments(appt: Appointment | null) {
  const { byPetId } = usePetGroups();
  const companions = appt ? companionsOf(appt.petId, byPetId) : [];
  const sameDayQuery = useQuery({
    queryKey: ["appointments", { from: appt?.date, to: appt?.date }],
    queryFn: () => appointmentsApi.listByRange(appt!.date, appt!.date),
    enabled: !!appt && appt.status === "scheduled" && companions.length > 0,
  });
  const appointments =
    appt && sameDayQuery.data ? companionAppointments(appt, byPetId, sameDayQuery.data) : [];
  const nameOf = (petId: string) => memberName(petId, byPetId);
  return {
    /** "Choco y Wicca": con quién va (vacío si no está en un grupo). */
    goesWith: joinNames(companions.map((m) => m.name)),
    appointments,
    names: joinNames(appointments.map((a) => nameOf(a.petId))),
    nameOf,
  };
}
