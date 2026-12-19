"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { translateBusinessRuleError } from "@/modules/shared/lib/api-errors";
import { schedulingApi } from "@/modules/shared/lib/scheduling-api";

// Re-programar las citas de una mascota después de cambiar su frecuencia
// (2026-12-18): vista previa (no escribe nada) → confirmar → reporte. Igual
// que "Programar agenda": el modal no se cierra mientras corre.
export function usePetReschedule(petId: string, onClose: () => void) {
  const queryClient = useQueryClient();
  const [refreshFailed, setRefreshFailed] = useState(false);

  const preview = useQuery({
    queryKey: ["pet-reschedule-preview", petId],
    queryFn: () => schedulingApi.previewPet(petId),
    // Cada apertura vuelve a planificar sobre el estado actual.
    staleTime: 0,
    gcTime: 0,
  });

  const run = useMutation({
    mutationFn: () => schedulingApi.runPet(petId),
    onSuccess: async () => {
      try {
        await queryClient.refetchQueries(
          { queryKey: ["appointments"], type: "active" },
          { throwOnError: true },
        );
      } catch {
        setRefreshFailed(true);
      }
      void queryClient.invalidateQueries({ queryKey: ["owners"] });
    },
  });

  return {
    preview: preview.data ?? null,
    previewLoading: preview.isFetching,
    // "Sin agenda programada" y "citas cargadas a mano" vienen como 409 con su mensaje.
    previewError: preview.isError ? translateBusinessRuleError(preview.error) : null,
    retryPreview: () => void preview.refetch(),
    confirm: () => run.mutate(),
    running: run.isPending,
    report: run.data ?? null,
    runError: run.isError ? translateBusinessRuleError(run.error) : null,
    refreshFailed,
    close: () => {
      if (!run.isPending) onClose();
    },
  };
}
