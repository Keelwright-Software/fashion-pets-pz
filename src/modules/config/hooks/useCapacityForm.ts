"use client";

import { useMemo } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";

import { dailyCapacity } from "@/modules/shared/lib/capacity";
import { servicesApi } from "@/modules/shared/lib/services-api";
import { shopConfigApi } from "@/modules/shared/lib/shop-config-api";
import {
  capacityFormSchema,
  type CapacityFormValues,
} from "@/modules/shared/lib/shop-config-schema";
import type { Service, ShopConfig } from "@/modules/shared/types";

import { useShopConfigSave } from "./useShopConfigSave";

/** Lo que cambió respecto de lo guardado. */
export interface CapacityChange {
  /** Solo si cambió el cupo de Grooming completo. */
  maxFullGroomPerDay?: number;
  services: { id: string; maxPetsPerDay: number }[];
}

function toFormValues(config: ShopConfig, services: readonly Service[]): CapacityFormValues {
  return {
    maxFullGroomPerDay: String(config.maxFullGroomPerDay),
    services: Object.fromEntries(services.map((s) => [s.id, String(s.maxPetsPerDay)])),
  };
}

/** Un valor del form como cupo válido (entero > 0), o null si todavía no lo es. */
function asCap(value: string | undefined): number | null {
  const n = Number(value?.trim());
  return value?.trim() && Number.isInteger(n) && n > 0 ? n : null;
}

// HU-4.2 + cupo por servicio (2026-12-08): todos los cupos en la card
// "Capacidad" — Grooming completo y cada servicio activo — con un solo
// Guardar. El total del día es la suma. Solo se escanea el impacto si cambió
// el cupo de Grooming completo (es el único que el backend revisa).
export function useCapacityForm(config: ShopConfig | undefined, services: readonly Service[]) {
  const queryClient = useQueryClient();
  // `values` re-sincroniza el form cuando cambia lo guardado; se recalcula por
  // contenido porque la lista de servicios activos es un array nuevo en cada render.
  const savedKey = JSON.stringify([
    config?.maxFullGroomPerDay,
    services.map((s) => [s.id, s.maxPetsPerDay]),
  ]);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- savedKey resume config y services
  const saved = useMemo(() => (config ? toFormValues(config, services) : undefined), [savedKey]);
  const form = useForm<CapacityFormValues>({
    resolver: zodResolver(capacityFormSchema),
    values: saved,
    defaultValues: { maxFullGroomPerDay: "", services: {} },
  });

  const save = useShopConfigSave<CapacityChange>("capacity", () => form.reset(), {
    persist: async (change) => {
      try {
        await Promise.all(
          change.services.map((s) => servicesApi.update(s.id, { maxPetsPerDay: s.maxPetsPerDay })),
        );
        return change.maxFullGroomPerDay !== undefined
          ? await shopConfigApi.update({ maxFullGroomPerDay: change.maxFullGroomPerDay })
          : await shopConfigApi.get();
      } finally {
        // Aunque falle a mitad de camino, la lista muestra lo que quedó guardado.
        if (change.services.length > 0) {
          void queryClient.invalidateQueries({ queryKey: ["services"] });
        }
      }
    },
    scanParams: (change) =>
      change.maxFullGroomPerDay === undefined
        ? null
        : { maxFullGroomPerDay: change.maxFullGroomPerDay },
  });

  const handleSubmit = form.handleSubmit((values) => {
    if (!config) return;
    const groom = Number(values.maxFullGroomPerDay);
    void save.submit({
      maxFullGroomPerDay: groom !== config.maxFullGroomPerDay ? groom : undefined,
      services: services
        .map((s) => ({ id: s.id, maxPetsPerDay: Number(values.services[s.id]) }))
        .filter((s, i) => s.maxPetsPerDay !== services[i]?.maxPetsPerDay),
    });
  });

  // Total en vivo con lo que se está escribiendo; si algún valor todavía no es
  // válido, el total guardado.
  const watched = form.watch();
  const liveGroom = asCap(watched.maxFullGroomPerDay);
  const liveServices = services.map((s) => asCap(watched.services?.[s.id]));
  const total =
    config && liveGroom !== null && liveServices.every((v) => v !== null)
      ? dailyCapacity(
          { maxFullGroomPerDay: liveGroom },
          services.map((s, i) => ({ active: true, maxPetsPerDay: liveServices[i] ?? 0 })),
        )
      : config
        ? dailyCapacity(config, services)
        : null;

  return {
    register: form.register,
    errors: form.formState.errors,
    handleSubmit,
    save,
    total,
  };
}
