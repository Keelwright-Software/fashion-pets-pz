"use client";

import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";

import { fetchAllPages } from "../lib/api-client";
import { ownersApi } from "../lib/owners-api";
import { petsApi } from "../lib/pets-api";

// Mascotas para un <select>, como "Nombre — Dueño" para desambiguar nombres
// repetidos entre dueños (caso real: dos "Chocolate"). Compartido entre el
// formulario de cita y la lista de espera.
export function usePetOptions() {
  // Todas las páginas, no solo la primera: el API limita cada página a 100 y
  // producción tiene más mascotas — las últimas en orden alfabético no se
  // podían agendar (ver .planning/LOG.md, 2026-12-08).
  const petsQuery = useQuery({
    queryKey: ["pets", "all"],
    queryFn: () => fetchAllPages((page, limit) => petsApi.list({ page, limit })),
  });
  // En paralelo con petsQuery (no encadenada): reusa GET /owners tal cual, sin
  // pedir el dueño mascota por mascota.
  const ownersQuery = useQuery({
    queryKey: ["owners", "all"],
    queryFn: () => fetchAllPages((page, limit) => ownersApi.list({ page, limit })),
  });
  const ownersById = useMemo(
    () => new Map(ownersQuery.data?.map((o) => [o.id, o]) ?? []),
    [ownersQuery.data],
  );
  const pets = useMemo(() => petsQuery.data ?? [], [petsQuery.data]);
  const petOptions = useMemo(
    () =>
      pets.map((p) => {
        const owner = ownersById.get(p.ownerId);
        return { id: p.id, label: owner ? `${p.name} — ${owner.name}` : p.name };
      }),
    [pets, ownersById],
  );

  return {
    pets,
    ownersById,
    petOptions,
    // Combinado: si solo mirara petsQuery, el select mostraría nombres sin
    // dueño hasta que llegue ownersQuery.
    loading: petsQuery.isLoading || ownersQuery.isLoading,
    error: petsQuery.isError || ownersQuery.isError,
  };
}
