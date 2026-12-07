"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { translateBusinessRuleError } from "@/modules/shared/lib/api-errors";
import { ownersApi } from "@/modules/shared/lib/owners-api";

// Botón "Eliminar" de la ficha del dueño (pedido del usuario, 2026-12-07).
// Pide confirmación; el API borra también sus mascotas, sus citas y sus
// entradas en la lista de espera. Al terminar vuelve a la lista de dueños.
export function useDeleteOwner(ownerId: string) {
  const queryClient = useQueryClient();
  const router = useRouter();
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const removal = useMutation({
    mutationFn: () => ownersApi.remove(ownerId),
    onSuccess: async () => {
      setAsking(false);
      router.push("/owners");
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["owners"] }),
        queryClient.invalidateQueries({ queryKey: ["pets"] }),
        queryClient.invalidateQueries({ queryKey: ["appointments"] }),
        queryClient.invalidateQueries({ queryKey: ["waiting-list"] }),
      ]);
    },
    onError: (err: unknown) => {
      setAsking(false);
      setError(translateBusinessRuleError(err));
    },
  });

  return {
    asking,
    ask: () => setAsking(true),
    cancel: () => setAsking(false),
    confirm: () => removal.mutate(),
    deleting: removal.isPending,
    error,
    clearError: () => setError(null),
  };
}
