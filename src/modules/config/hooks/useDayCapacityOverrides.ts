"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { translateApiError } from "@/modules/shared/lib/api-errors";
import { dayCapacityApi } from "@/modules/shared/lib/day-capacity-api";
import {
  dayCapacityFormSchema,
  type DayCapacityFormValues,
} from "@/modules/shared/lib/shop-config-schema";
import type { DayCapacityOverride } from "@/modules/shared/types";

const EMPTY_FORM: DayCapacityFormValues = { date: "", maxPets: "", label: "" };
const QUERY_KEY = ["day-capacity-overrides"];

/** Un día cuyas citas agendadas ya superan su cupo (nada se mueve solo). */
export const isOverCap = (o: Pick<DayCapacityOverride, "maxPets" | "scheduledCount">) =>
  o.scheduledCount > o.maxPets;

// Cupo del día por fecha (2026-12-18): "el 24/12 solo atiendo 5". Alta,
// edición (cupo y etiqueta) y baja, como los bloqueos. Si al guardar el día ya
// tiene más citas que el cupo, se avisa: ninguna cita se mueve ni se borra.
export function useDayCapacityOverrides() {
  const queryClient = useQueryClient();
  const listQuery = useQuery({ queryKey: QUERY_KEY, queryFn: dayCapacityApi.list });
  const form = useForm<DayCapacityFormValues>({
    resolver: zodResolver(dayCapacityFormSchema),
    defaultValues: EMPTY_FORM,
  });

  const [editing, setEditing] = useState<DayCapacityOverride | null>(null);
  const [toDelete, setToDelete] = useState<DayCapacityOverride | null>(null);
  const [overCap, setOverCap] = useState<DayCapacityOverride | null>(null);
  const [error, setError] = useState<string | null>(null);

  const persist = useMutation({
    mutationFn: (values: DayCapacityFormValues) => {
      const input = {
        maxPets: Number(values.maxPets),
        label: values.label.trim() || null,
      };
      return editing
        ? dayCapacityApi.update(editing.id, input)
        : dayCapacityApi.create({ ...input, date: values.date });
    },
    onSuccess: async (saved) => {
      form.reset(EMPTY_FORM);
      setEditing(null);
      if (isOverCap(saved)) setOverCap(saved);
      await queryClient.invalidateQueries({ queryKey: QUERY_KEY });
    },
    onError: (err: unknown) => setError(translateApiError(err)),
  });

  const removal = useMutation({
    mutationFn: (id: string) => dayCapacityApi.remove(id),
    onSuccess: async (_, id) => {
      setToDelete(null);
      if (editing?.id === id) cancelEdit();
      await queryClient.invalidateQueries({ queryKey: QUERY_KEY });
    },
    onError: (err: unknown) => {
      setToDelete(null);
      setError(translateApiError(err));
    },
  });

  function startEdit(o: DayCapacityOverride) {
    setEditing(o);
    form.reset({ date: o.date, maxPets: String(o.maxPets), label: o.label ?? "" });
  }

  function cancelEdit() {
    setEditing(null);
    form.reset(EMPTY_FORM);
  }

  return {
    overrides: listQuery.data ?? [],
    loading: listQuery.isPending,
    loadError: listQuery.isError,
    reload: () => void listQuery.refetch(),
    control: form.control,
    register: form.register,
    errors: form.formState.errors,
    handleSubmit: form.handleSubmit((values) => persist.mutate(values)),
    busy: persist.isPending,
    editing,
    startEdit,
    cancelEdit,
    toDelete,
    requestDelete: setToDelete,
    closeDelete: () => setToDelete(null),
    confirmDelete: () => toDelete && removal.mutate(toDelete.id),
    deleting: removal.isPending,
    overCap,
    closeOverCap: () => setOverCap(null),
    error,
    clearError: () => setError(null),
  };
}
