"use client";

import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { usePetGroups } from "@/modules/shared/hooks/usePetGroups";
import { translateBusinessRuleError } from "@/modules/shared/lib/api-errors";
import { petGroupsApi, type PetGroup } from "@/modules/shared/lib/pet-groups-api";
import { petsApi } from "@/modules/shared/lib/pets-api";

const SEARCH_DEBOUNCE_MS = 300;
export const MAX_GROUP_SIZE = 6;

export interface SelectedPet {
  petId: string;
  name: string;
  ownerName: string;
}

export interface SearchResult extends SelectedPet {
  /** Ya está en otro grupo: no se puede sumar hasta quitarla de ahí. */
  takenBy: string | null;
}

// Mascotas que van juntas (pedido del usuario, 2026-12-07): armar, editar y
// quitar grupos. La mascota se busca por nombre en el servidor (hay más de
// las 100 que trae una página).
export function usePetGroupsSection() {
  const queryClient = useQueryClient();
  const { groups, byPetId, loading, error: loadError, reload } = usePetGroups();

  // null = cerrado; "new" = alta; un PetGroup = edición.
  const [editing, setEditing] = useState<PetGroup | "new" | null>(null);
  const [selected, setSelected] = useState<SelectedPet[]>([]);
  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");
  const [removing, setRemoving] = useState<PetGroup | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(search.trim()), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [search]);

  const searchQuery = useQuery({
    queryKey: ["pets", { q: debounced, limit: 8 }],
    queryFn: () => petsApi.list({ q: debounced, limit: 8 }),
    enabled: editing !== null && debounced.length >= 2,
  });

  const editingId = editing && editing !== "new" ? editing.id : null;
  const selectedIds = new Set(selected.map((p) => p.petId));
  const results: SearchResult[] =
    debounced.length >= 2
      ? (searchQuery.data?.data ?? [])
          .filter((p) => !selectedIds.has(p.id))
          .map((p) => {
            const other = byPetId.get(p.id);
            return {
              petId: p.id,
              name: p.name,
              ownerName: p.ownerName ?? "",
              takenBy:
                other && other.id !== editingId
                  ? other.members
                      .filter((m) => m.petId !== p.id)
                      .map((m) => m.name)
                      .join(", ")
                  : null,
            };
          })
      : [];

  const saveMutation = useMutation({
    mutationFn: (petIds: string[]) =>
      editingId ? petGroupsApi.update(editingId, petIds) : petGroupsApi.create(petIds),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["pet-groups"] });
      setEditing(null);
    },
    onError: (err: unknown) => setError(translateBusinessRuleError(err)),
  });

  const removeMutation = useMutation({
    mutationFn: (g: PetGroup) => petGroupsApi.remove(g.id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["pet-groups"] });
      setRemoving(null);
    },
    onError: (err: unknown) => {
      setRemoving(null);
      setError(translateBusinessRuleError(err));
    },
  });

  function open(target: PetGroup | "new") {
    setSelected(
      target === "new"
        ? []
        : target.members.map((m) => ({ petId: m.petId, name: m.name, ownerName: m.ownerName })),
    );
    setSearch("");
    setDebounced("");
    setEditing(target);
  }

  function add(pet: SearchResult) {
    if (pet.takenBy || selected.length >= MAX_GROUP_SIZE) return;
    setSelected((s) => [...s, { petId: pet.petId, name: pet.name, ownerName: pet.ownerName }]);
    setSearch("");
    setDebounced("");
  }

  function move(index: number, dir: -1 | 1) {
    setSelected((s) => {
      const target = index + dir;
      if (target < 0 || target >= s.length) return s;
      const next = [...s];
      [next[index], next[target]] = [next[target]!, next[index]!];
      return next;
    });
  }

  return {
    groups,
    loading,
    loadError,
    reload,
    editing,
    openNew: () => open("new"),
    openEdit: (g: PetGroup) => open(g),
    close: () => setEditing(null),
    selected,
    search,
    setSearch,
    searching: searchQuery.isFetching,
    searchError: searchQuery.isError,
    results,
    full: selected.length >= MAX_GROUP_SIZE,
    add,
    removeSelected: (petId: string) => setSelected((s) => s.filter((p) => p.petId !== petId)),
    move,
    canSave: selected.length >= 2 && !saveMutation.isPending,
    save: () => {
      setError(null);
      saveMutation.mutate(selected.map((p) => p.petId));
    },
    saving: saveMutation.isPending,
    removing,
    askRemove: setRemoving,
    cancelRemove: () => setRemoving(null),
    confirmRemove: () => removing && removeMutation.mutate(removing),
    deleting: removeMutation.isPending,
    error,
    clearError: () => setError(null),
  };
}
