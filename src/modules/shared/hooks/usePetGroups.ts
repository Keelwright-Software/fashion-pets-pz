"use client";

import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";

import { groupsByPetId } from "../lib/pet-groups";
import { petGroupsApi } from "../lib/pet-groups-api";

// Mascotas que van juntas. Lo comparten la pantalla Parejas (el apartado para
// armarlas) y la Agenda (mover o cancelar las dos citas juntas).
export function usePetGroups() {
  const query = useQuery({ queryKey: ["pet-groups"], queryFn: petGroupsApi.list });
  const groups = useMemo(() => query.data ?? [], [query.data]);
  const byPetId = useMemo(() => groupsByPetId(groups), [groups]);
  return {
    groups,
    byPetId,
    loading: query.isPending,
    error: query.isError,
    reload: () => void query.refetch(),
  };
}
