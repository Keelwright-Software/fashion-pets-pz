"use client";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";

import {
  capacityFormSchema,
  type CapacityFormValues,
} from "@/modules/shared/lib/shop-config-schema";
import type { ShopConfig } from "@/modules/shared/types";

import { useShopConfigSave } from "./useShopConfigSave";

// HU-4.2 — cupo diario de Grooming completo (la capacidad del día es la suma de
// este y los cupos de cada servicio). La duración de cada servicio ahora vive en el
// catálogo de servicios (Épica 8, ServicesSection).
export function useCapacityForm(config: ShopConfig | undefined) {
  const form = useForm<CapacityFormValues>({
    resolver: zodResolver(capacityFormSchema),
    // `values` re-sincroniza el form cuando llega (o cambia) la config.
    values: config
      ? {
          maxFullGroomPerDay: String(config.maxFullGroomPerDay),
        }
      : undefined,
    defaultValues: { maxFullGroomPerDay: "" },
  });

  // reset() sin argumentos vuelve a `values` (la config guardada).
  const save = useShopConfigSave("capacity", () => form.reset());

  const handleSubmit = form.handleSubmit((values) =>
    save.submit({
      maxFullGroomPerDay: Number(values.maxFullGroomPerDay),
    }),
  );

  return { register: form.register, errors: form.formState.errors, handleSubmit, save };
}
