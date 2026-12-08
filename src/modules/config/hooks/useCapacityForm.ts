"use client";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";

import {
  capacityFormSchema,
  type CapacityFormValues,
} from "@/modules/shared/lib/shop-config-schema";
import type { ShopConfig } from "@/modules/shared/types";

import { useShopConfigSave } from "./useShopConfigSave";

// HU-4.2 — capacidad diaria. La duración de cada servicio ahora vive en el
// catálogo de servicios (Épica 8, ServicesSection).
export function useCapacityForm(config: ShopConfig | undefined) {
  const form = useForm<CapacityFormValues>({
    resolver: zodResolver(capacityFormSchema),
    // `values` re-sincroniza el form cuando llega (o cambia) la config.
    values: config
      ? {
          maxPetsPerDay: String(config.maxPetsPerDay),
          // Sin definir hasta que el Admin lo fije (migración 2026-12-07).
          maxFullGroomPerDay:
            config.maxFullGroomPerDay == null ? "" : String(config.maxFullGroomPerDay),
        }
      : undefined,
    defaultValues: { maxPetsPerDay: "", maxFullGroomPerDay: "" },
  });

  // reset() sin argumentos vuelve a `values` (la config guardada).
  const save = useShopConfigSave("capacity", () => form.reset());

  const handleSubmit = form.handleSubmit((values) =>
    save.submit({
      maxPetsPerDay: Number(values.maxPetsPerDay),
      maxFullGroomPerDay: Number(values.maxFullGroomPerDay),
    }),
  );

  return { register: form.register, errors: form.formState.errors, handleSubmit, save };
}
