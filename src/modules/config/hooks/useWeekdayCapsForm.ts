"use client";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";

import { DAY_OPTIONS } from "@/modules/shared/lib/labels";
import { shopConfigApi } from "@/modules/shared/lib/shop-config-api";
import {
  weekdayCapsFormSchema,
  type WeekdayCapsFormValues,
} from "@/modules/shared/lib/shop-config-schema";
import type { ShopConfig, Weekday } from "@/modules/shared/types";

import { useShopConfigSave } from "./useShopConfigSave";

export type WeekdayCaps = Partial<Record<Weekday, number>>;

function toFormValues(config: ShopConfig): WeekdayCapsFormValues {
  const caps = config.weekdayMaxPets ?? {};
  return {
    days: Object.fromEntries(DAY_OPTIONS.map((d) => [d, caps[d] ? String(caps[d]) : ""])),
  };
}

/** Los valores del form como mapa: un día vacío no tiene cupo propio. */
export function toWeekdayCaps(values: WeekdayCapsFormValues): WeekdayCaps {
  const caps: WeekdayCaps = {};
  for (const d of DAY_OPTIONS) {
    const raw = values.days[d]?.trim();
    if (raw) caps[d] = Number(raw);
  }
  return caps;
}

const sameCaps = (a: WeekdayCaps, b: WeekdayCaps) =>
  DAY_OPTIONS.every((d) => (a[d] ?? null) === (b[d] ?? null));

// Cupo del día por día de la semana (2026-12-18): "los sábados atiendo 5".
// Antes de guardar se revisa si algún día ya tiene más citas que el cupo
// nuevo; se avisa y nada se mueve.
export function useWeekdayCapsForm(config: ShopConfig | undefined) {
  const form = useForm<WeekdayCapsFormValues>({
    resolver: zodResolver(weekdayCapsFormSchema),
    values: config ? toFormValues(config) : undefined,
    defaultValues: { days: {} },
  });

  const save = useShopConfigSave<WeekdayCaps>("dayCap", () => form.reset(), {
    persist: (caps) => shopConfigApi.update({ weekdayMaxPets: caps }),
    // Sin ningún cupo no hay nada que pueda quedar pasado.
    scanParams: (caps) => (Object.keys(caps).length > 0 ? { weekdayMaxPets: caps } : null),
  });

  const handleSubmit = form.handleSubmit((values) => {
    const caps = toWeekdayCaps(values);
    if (config && sameCaps(caps, config.weekdayMaxPets ?? {})) return;
    void save.submit(caps);
  });

  return {
    register: form.register,
    errors: form.formState.errors,
    watch: form.watch,
    handleSubmit,
    save,
  };
}
