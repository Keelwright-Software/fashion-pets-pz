import { ApiError } from "./api-client";
import { PartialMoveError } from "./pet-groups";

// Traducción genérica de errores de la API para forms de creación/edición —
// la mayoría de estos casos ya están bloqueados por la validación
// client-side, así que un mensaje genérico por status alcanza (a diferencia
// de auth-errors.ts, que sí necesita distinguir por código específico).
export function translateApiError(err: unknown): string {
  if (err instanceof ApiError) {
    if (err.status === 404) {
      return "Ya no existe — puede que lo hayan eliminado.";
    }
    if (err.status === 409) {
      return "No se pudo guardar por un conflicto con otro registro.";
    }
    if (err.status >= 400 && err.status < 500) {
      return "Revisá los datos ingresados e intentá de nuevo.";
    }
  }
  return "Ocurrió un error. Intentá de nuevo.";
}

// Los 409 de reglas de negocio del API traen un mensaje específico y
// accionable — se muestra tal cual en vez del genérico de translateApiError().
// Lo usan las citas (horario/capacidad/blackout/overlap, desde el form manual
// y el drag-and-drop) y el catálogo de servicios (nombre repetido).
export function translateBusinessRuleError(err: unknown): string {
  if (err instanceof ApiError && err.status === 409) {
    return err.messages.join(" ");
  }
  return translateApiError(err);
}

export const translateAppointmentError = translateBusinessRuleError;

/**
 * Si la cita no entró porque el cupo de ese día ya está lleno, el mensaje de
 * la API ("Ese día ya tiene el máximo de…"); si no, null. Ese caso no es un
 * error: se pregunta si agendar igual y se vuelve a mandar con `allowOverCapacity`.
 * También cuando la que no entró es una del grupo (las demás ya se movieron).
 */
export function dayFullMessage(err: unknown): string | null {
  const cause = err instanceof PartialMoveError ? err.reason : err;
  return cause instanceof ApiError && cause.code === "DAY_FULL" ? cause.messages.join(" ") : null;
}
