import { z } from "zod";

import { isGroomingUnit, MAX_GROOMING_EVERY } from "./grooming-frequency";

// Mismas reglas que Fashion_Pets_PZ-API/src/pets/dto/pet.schema.ts — repos
// separados, sync a mano. `breed` es requerido acá y en el backend (antes
// solo se validaba en el frontend, ver .planning/LOG.md 2026-08-31).
export const petFormSchema = z
  .object({
    name: z.string().trim().min(1, "El nombre es obligatorio."),
    breed: z.string().trim().min(1, "La raza es obligatoria."),
    size: z.string().min(1, "Elegí un tamaño."),
    isAggressive: z.boolean(),
    needsPickup: z.boolean(),
    // Ubicación propia (opcional): si no se marca, la mascota usa la del dueño.
    hasOwnLocation: z.boolean(),
    locationAddress: z.string().trim(),
    point: z.object({ lat: z.number(), lng: z.number() }).nullable(),
    // Frecuencia "cada N <unidad>": unidad vacía = sin definir.
    groomingEvery: z.string(),
    groomingUnit: z.string(),
    avgServiceDuration: z.string(),
    // Última cita (opcional), pasada o futura: la base desde la que
    // "Programar agenda" calcula las siguientes. El API la guarda como cita
    // completada si ya pasó, o programada si es futura.
    lastVisitDate: z.string(),
  })
  .superRefine((v, ctx) => {
    if (v.groomingUnit && isGroomingUnit(v.groomingUnit)) {
      const every = Number(v.groomingEvery);
      const max = MAX_GROOMING_EVERY[v.groomingUnit];
      if (!v.groomingEvery.trim() || !Number.isInteger(every) || every < 1 || every > max) {
        ctx.addIssue({
          code: "custom",
          path: ["groomingEvery"],
          message: `Elegí un número entero entre 1 y ${max}.`,
        });
      }
    }
    if (v.hasOwnLocation && !v.point && !v.locationAddress) {
      ctx.addIssue({
        code: "custom",
        path: ["point"],
        message: "Marcá el punto en el mapa o escribí una dirección.",
      });
    }
  });

export type PetFormValues = z.infer<typeof petFormSchema>;
