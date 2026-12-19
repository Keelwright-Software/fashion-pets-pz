"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { translateApiError } from "@/modules/shared/lib/api-errors";
import {
  shopConfigApi,
  type ShopConfigImpact,
  type ShopConfigImpactParams,
  type ShopConfigInput,
} from "@/modules/shared/lib/shop-config-api";
import type { ShopConfig } from "@/modules/shared/types";

export type ImpactKind = "capacity" | "hours" | "dayCap";

// Cada sección solo avisa sobre lo que ella cambia: guardar la capacidad no
// debería listar citas que ya estaban fuera de horario desde antes, y el cupo
// por día de la semana no lista los días con cupo por fecha (no cambian).
export function relevantImpact(kind: ImpactKind, impact: ShopConfigImpact): ShopConfigImpact {
  const none: ShopConfigImpact = { outOfHours: [], overCapacityDays: [], overDayCapDays: [] };
  switch (kind) {
    case "capacity":
      return { ...none, overCapacityDays: impact.overCapacityDays };
    case "hours":
      return { ...none, outOfHours: impact.outOfHours };
    case "dayCap":
      return {
        ...none,
        overDayCapDays: (impact.overDayCapDays ?? []).filter((d) => d.source === "weekday"),
      };
  }
}

function hasImpact(impact: ShopConfigImpact): boolean {
  return (
    impact.outOfHours.length > 0 ||
    impact.overCapacityDays.length > 0 ||
    impact.overDayCapDays.length > 0
  );
}

// Flujo compartido de guardado de capacidad (HU-4.2) y horario (HU-4.3):
//   1. escanear el impacto sobre citas futuras (solo lectura),
//   2. si hay impacto, avisar — nunca se cancela ni se mueve nada,
//   3. PATCH, con el spinner hasta que responde el servidor,
//   4. refrescar la agenda (y avisar si ese refresco falla).
// `onCancel`: el Admin descartó el cambio desde un modal — el form vuelve a
// mostrar el valor guardado en vez de quedarse con el que no se guardó.
//
// Por defecto guarda un PATCH de /shop-config. `persist` y `scanParams` dejan
// usar el mismo flujo para otra cosa (la card de Capacidad guarda también los
// cupos de los servicios); `scanParams` devuelve null cuando no hay nada que
// revisar (p. ej. no cambió el cupo de Grooming completo).
export interface ShopConfigSaveOptions<TInput> {
  persist: (input: TInput) => Promise<ShopConfig>;
  scanParams: (input: TInput) => ShopConfigImpactParams | null;
}

const DEFAULT_OPTIONS: ShopConfigSaveOptions<ShopConfigInput> = {
  persist: shopConfigApi.update,
  scanParams: (input) => ({
    openTime: input.openTime,
    closeTime: input.closeTime,
    maxFullGroomPerDay: input.maxFullGroomPerDay,
    openWeekdays: input.openWeekdays,
  }),
};

export function useShopConfigSave<TInput = ShopConfigInput>(
  kind: ImpactKind,
  onCancel?: () => void,
  options: ShopConfigSaveOptions<TInput> = DEFAULT_OPTIONS as unknown as ShopConfigSaveOptions<TInput>,
) {
  const queryClient = useQueryClient();
  const [pending, setPending] = useState<{
    input: TInput;
    impact: ShopConfigImpact;
  } | null>(null);
  const [scanFailedFor, setScanFailedFor] = useState<TInput | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshFailed, setRefreshFailed] = useState(false);
  const [saved, setSaved] = useState(false);

  const scan = useMutation({ mutationFn: shopConfigApi.impact });

  const save = useMutation({
    mutationFn: (input: TInput) => options.persist(input),
    onSuccess: async (config) => {
      queryClient.setQueryData(["shop-config"], config);
      setPending(null);
      setSaved(true);
      try {
        await queryClient.refetchQueries(
          { queryKey: ["appointments"], type: "active" },
          { throwOnError: true },
        );
      } catch {
        setRefreshFailed(true);
      }
    },
    onError: (err: unknown) => {
      setPending(null);
      setError(translateApiError(err));
    },
  });

  async function submit(input: TInput) {
    setSaved(false);
    setScanFailedFor(null);
    const params = options.scanParams(input);
    if (!params) {
      save.mutate(input);
      return;
    }
    let impact: ShopConfigImpact;
    try {
      impact = relevantImpact(kind, await scan.mutateAsync(params));
    } catch {
      setScanFailedFor(input);
      return;
    }
    if (hasImpact(impact)) {
      setPending({ input, impact });
      return;
    }
    save.mutate(input);
  }

  function confirmPending() {
    if (pending) save.mutate(pending.input);
  }

  function retryScan() {
    if (scanFailedFor) void submit(scanFailedFor);
  }

  function saveWithoutScan() {
    if (!scanFailedFor) return;
    const input = scanFailedFor;
    setScanFailedFor(null);
    save.mutate(input);
  }

  return {
    submit,
    busy: scan.isPending || save.isPending,
    saving: save.isPending,
    saved,
    pending,
    confirmPending,
    cancelPending: () => {
      setPending(null);
      onCancel?.();
    },
    scanFailed: scanFailedFor != null,
    retryScan,
    saveWithoutScan,
    dismissScanFailed: () => {
      setScanFailedFor(null);
      onCancel?.();
    },
    error,
    clearError: () => setError(null),
    refreshFailed,
    clearRefreshFailed: () => setRefreshFailed(false),
  };
}

// Lo que usan los modales: no dependen del tipo de lo que se guarda.
export type ShopConfigSave = Omit<ReturnType<typeof useShopConfigSave>, "submit" | "pending"> & {
  pending: { impact: ShopConfigImpact } | null;
};
