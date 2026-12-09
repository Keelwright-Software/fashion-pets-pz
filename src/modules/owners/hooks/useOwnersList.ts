"use client";

import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";

import { ApiError } from "@/modules/shared/lib/api-client";
import { ownersApi } from "@/modules/shared/lib/owners-api";

const PAGE_SIZE = 20;

/** Filtros de la lista (se combinan entre sí y con la búsqueda). Vacío = sin filtro. */
export interface OwnerFilters {
  fixedDay: string;
  petCount: "" | "one" | "many";
  petSize: string;
  needsPickup: boolean;
  aggressive: boolean;
  noHistory: boolean;
}

export const NO_FILTERS: OwnerFilters = {
  fixedDay: "",
  petCount: "",
  petSize: "",
  needsPickup: false,
  aggressive: false,
  noHistory: false,
};

/** Parámetros de la API: solo los filtros activos. */
export function filterParams(f: OwnerFilters): Record<string, string> {
  const params: Record<string, string> = {};
  if (f.fixedDay) params.fixedDay = f.fixedDay;
  if (f.petCount) params.petCount = f.petCount;
  if (f.petSize) params.petSize = f.petSize;
  if (f.needsPickup) params.needsPickup = "true";
  if (f.aggressive) params.aggressive = "true";
  if (f.noHistory) params.noHistory = "true";
  return params;
}
const SEARCH_DEBOUNCE_MS = 300;

// Puerto de la pantalla "Dueños — Lista" (renderOwnersList() en app.js),
// ahora contra la API real, paginada y con búsqueda server-side (debounced)
// — TanStack Query cachea por (page, q) y evita re-pedir lo mismo.
export function useOwnersList() {
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState<OwnerFilters>(NO_FILTERS);
  const params = filterParams(filters);
  const activeFilters = Object.keys(params).length;

  function setFilter<K extends keyof OwnerFilters>(key: K, value: OwnerFilters[K]) {
    setFilters((f) => ({ ...f, [key]: value }));
    setPage(1);
  }

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(query.trim());
      setPage(1);
    }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [query]);

  const { data, isLoading, error } = useQuery({
    queryKey: ["owners", { page, q: debouncedQuery, ...params }],
    queryFn: () =>
      ownersApi.list({ page, limit: PAGE_SIZE, q: debouncedQuery || undefined, ...params }),
    placeholderData: (previous) => previous,
  });

  const total = data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return {
    query,
    setQuery,
    filters,
    setFilter,
    activeFilters,
    clearFilters: () => {
      setFilters(NO_FILTERS);
      setPage(1);
    },
    owners: data?.data ?? [],
    page,
    setPage,
    totalPages,
    total,
    loading: isLoading,
    error: error
      ? error instanceof ApiError
        ? error.messages.join(" ")
        : "No se pudieron cargar los dueños."
      : null,
  };
}
