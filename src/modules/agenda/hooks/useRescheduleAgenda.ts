"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { translateBusinessRuleError } from "@/modules/shared/lib/api-errors";
import { schedulingApi } from "@/modules/shared/lib/scheduling-api";

// Re-programar toda la agenda (2026-12-21): vista previa (no escribe nada) →
// confirmar → reporte. Solo borra y vuelve a crear las automáticas futuras sin
// editar. Como "Programar agenda": el modal no se cierra mientras corre.
export function useRescheduleAgenda() {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [refreshFailed, setRefreshFailed] = useState(false);

  const preview = useQuery({
    queryKey: ["agenda-reschedule-preview"],
    queryFn: schedulingApi.previewAgenda,
    enabled: open,
    // Cada apertura vuelve a planificar sobre el estado actual.
    staleTime: 0,
    gcTime: 0,
  });

  const run = useMutation({
    mutationFn: schedulingApi.runAgenda,
    onSuccess: async () => {
      try {
        await queryClient.refetchQueries(
          { queryKey: ["appointments"], type: "active" },
          { throwOnError: true },
        );
      } catch {
        setRefreshFailed(true);
      }
    },
  });

  function close() {
    if (run.isPending) return;
    setOpen(false);
    setRefreshFailed(false);
    run.reset();
  }

  return {
    open,
    start: () => setOpen(true),
    close,
    preview: preview.data ?? null,
    previewLoading: preview.isFetching,
    // "Sin agenda programada" viene como 409 con su mensaje.
    previewError: preview.isError ? translateBusinessRuleError(preview.error) : null,
    retryPreview: () => void preview.refetch(),
    confirm: () => run.mutate(),
    running: run.isPending,
    report: run.data ?? null,
    // El candado y "la agenda cambió mientras tanto" vienen como 409 con su mensaje.
    runError: run.isError ? translateBusinessRuleError(run.error) : null,
    refreshFailed,
  };
}
