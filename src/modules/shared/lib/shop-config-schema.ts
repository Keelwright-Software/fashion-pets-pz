import { z } from "zod";

// Espejo de UpdateShopConfigDto / CreateBlackoutPeriodDto del backend
// (Fashion_Pets_PZ-API) — los repos no comparten código, se mantienen en
// sync a mano. Mensajes separados por caso porque HU-4.2 pide uno distinto
// para cero, negativo, no numérico y decimal.

function positiveIntegerIssue(value: string): string | null {
  if (!/^-?\d+(\.\d+)?$/.test(value)) return "Debe ser un valor numérico.";
  const n = Number(value);
  if (!Number.isInteger(n)) return "Debe ser un número entero, sin decimales.";
  if (n < 0) return "Debe ser un número positivo.";
  if (n === 0) return "Debe ser un número entero positivo (mayor a 0).";
  return null;
}

// Un cupo diario: entero positivo, con un mensaje propio si está vacío.
function dailyCapField(emptyMessage: string) {
  return z
    .string()
    .trim()
    .superRefine((value, ctx) => {
      const issue = value === "" ? emptyMessage : positiveIntegerIssue(value);
      if (issue) ctx.addIssue({ code: "custom", message: issue });
    });
}

// Card "Capacidad": todos los cupos en un solo lugar. No hay un cupo general:
// la capacidad del día es la suma del de Grooming completo y el de cada
// servicio activo del catálogo (`services`, por id de servicio).
export const capacityFormSchema = z.object({
  maxFullGroomPerDay: dailyCapField("Ingresá cuántos grooming completos por día."),
  services: z.record(z.string(), dailyCapField("Ingresá cuántas mascotas por día.")),
});

export type CapacityFormValues = z.infer<typeof capacityFormSchema>;

// Cupo del día (2026-12-18): total de mascotas de todos los servicios. Vacío =
// ese día no tiene cupo propio (el total es la suma de los cupos por servicio).
const optionalDayCap = z
  .string()
  .trim()
  .superRefine((value, ctx) => {
    const issue = value === "" ? null : positiveIntegerIssue(value);
    if (issue) ctx.addIssue({ code: "custom", message: issue });
  });

export const weekdayCapsFormSchema = z.object({
  days: z.record(z.string(), optionalDayCap),
});

export type WeekdayCapsFormValues = z.infer<typeof weekdayCapsFormSchema>;

export const dayCapacityFormSchema = z.object({
  date: z.string().min(1, "Elegí una fecha."),
  maxPets: dailyCapField("Ingresá cuántas mascotas se atienden ese día."),
  label: z.string().trim().max(200, "Máximo 200 caracteres."),
});

export type DayCapacityFormValues = z.infer<typeof dayCapacityFormSchema>;

const REQUIRED_HOURS = "La apertura y el cierre son obligatorios.";

export const hoursFormSchema = z
  .object({
    openTime: z.string().min(1, REQUIRED_HOURS),
    closeTime: z.string().min(1, REQUIRED_HOURS),
    openWeekdays: z.array(z.string()).min(1, "Elegí al menos un día de atención."),
  })
  .refine((v) => !v.openTime || !v.closeTime || v.closeTime > v.openTime, {
    path: ["closeTime"],
    message: "El cierre debe ser posterior a la apertura.",
  });

export type HoursFormValues = z.infer<typeof hoursFormSchema>;

export const blackoutFormSchema = z
  .object({
    startDate: z.string().min(1, "Elegí una fecha de inicio."),
    endDate: z.string().min(1, "Elegí una fecha de fin."),
    label: z.string().trim().max(200, "Máximo 200 caracteres."),
  })
  .refine((v) => !v.startDate || !v.endDate || v.endDate >= v.startDate, {
    path: ["endDate"],
    message: "La fecha final debe ser igual o posterior al inicio.",
  });

export type BlackoutFormValues = z.infer<typeof blackoutFormSchema>;
