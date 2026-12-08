// Mascotas que van juntas (p. ej. Choco y Wicca, de dueños distintos):
// reglas puras que comparten la pantalla Parejas y la Agenda.

import { minutesToTime, timeToMinutes } from "./date-utils";
import { frequencyLabel, isGroomingUnit } from "./grooming-frequency";
import type { PetGroup, PetGroupMember } from "./pet-groups-api";
import type { Appointment } from "../types";

/** petId → su grupo. */
export function groupsByPetId(groups: readonly PetGroup[]): Map<string, PetGroup> {
  const map = new Map<string, PetGroup>();
  for (const g of groups) for (const m of g.members) map.set(m.petId, g);
  return map;
}

/** Las otras mascotas del grupo de `petId` (vacío si no está en ninguno). */
export function companionsOf(
  petId: string,
  byPet: ReadonlyMap<string, PetGroup>,
): PetGroupMember[] {
  return byPet.get(petId)?.members.filter((m) => m.petId !== petId) ?? [];
}

/** El nombre de una mascota que está en un grupo (no depende de la página de mascotas cargada). */
export function memberName(petId: string, byPet: ReadonlyMap<string, PetGroup>): string {
  return byPet.get(petId)?.members.find((m) => m.petId === petId)?.name ?? "otra mascota";
}

/** "Choco y Wicca", "Choco, Wicca y Luna". */
export function joinNames(names: readonly string[]): string {
  if (names.length <= 1) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} y ${names.at(-1)}`;
}

/**
 * Las citas activas de las compañeras de grupo el mismo día que `appt`: las
 * que se ofrece mover o cancelar junto con ella.
 */
export function companionAppointments(
  appt: Appointment,
  byPet: ReadonlyMap<string, PetGroup>,
  appointments: readonly Appointment[],
): Appointment[] {
  const ids = new Set(companionsOf(appt.petId, byPet).map((m) => m.petId));
  return appointments.filter(
    (a) => a.id !== appt.id && ids.has(a.petId) && a.date === appt.date && a.status === "scheduled",
  );
}

/**
 * Hora de una compañera al mover la cita principal de `from` a `to`: la misma
 * distancia que tenían (si iba justo después, sigue justo después).
 */
export function shiftedStart(companionStart: string, from: string, to: string): string {
  const minutes = timeToMinutes(companionStart) + timeToMinutes(to) - timeToMinutes(from);
  return minutesToTime(Math.min(Math.max(minutes, 0), 23 * 60 + 59));
}

/** Aviso si las integrantes tienen frecuencias distintas (el grupo usa la más corta). */
export function mixedFrequencyWarning(group: PetGroup): string | null {
  const labels = group.members.map((m) =>
    m.groomingEvery != null && m.groomingUnit && isGroomingUnit(m.groomingUnit)
      ? frequencyLabel({ every: m.groomingEvery, unit: m.groomingUnit })
      : null,
  );
  const known = labels.filter((l): l is string => l !== null);
  if (new Set(known).size <= 1) return null;
  return "Tienen frecuencias distintas: la agenda automática usa la más corta para todo el grupo.";
}

/** Se movió una cita y otra de su grupo no: dice cuál quedó y por qué. */
export class PartialMoveError extends Error {
  constructor(
    readonly moved: string[],
    readonly failed: string,
    readonly reason: unknown,
  ) {
    super("partial move");
  }
}

export function partialMoveMessage(err: unknown, translate: (err: unknown) => string): string {
  return err instanceof PartialMoveError
    ? `Se movió la cita de ${joinNames(err.moved)}, pero no la de ${err.failed}: ${translate(err.reason)}`
    : translate(err);
}
