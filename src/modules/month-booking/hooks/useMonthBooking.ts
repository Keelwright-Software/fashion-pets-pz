"use client";

import { useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { useServices } from "@/modules/shared/hooks/useServices";
import { translateApiError } from "@/modules/shared/lib/api-errors";
import { toISODate } from "@/modules/shared/lib/date-utils";
import {
  monthBookingApi,
  type MonthBookingPet,
  type MonthBookingReport,
} from "@/modules/shared/lib/month-booking-api";
import { closedDayMessage, isOpenDayISO } from "@/modules/shared/lib/open-days";
import { shopConfigApi } from "@/modules/shared/lib/shop-config-api";

import {
  applyResults,
  fixedDayWarning,
  shiftMonth,
  toBatchItems,
  type DraftEntry,
} from "../lib/month-booking";

/** Lo que el último envío dejó: cuántas se agendaron y cuántas no. */
interface Outcome {
  created: number;
  failed: number;
}

export function useMonthBooking() {
  const queryClient = useQueryClient();
  const todayIso = toISODate(new Date());
  const [month, setMonth] = useState(todayIso.slice(0, 7));
  const [showAll, setShowAll] = useState(false);
  const [entries, setEntries] = useState<DraftEntry[]>([]);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const nextKey = useRef(0);

  const monthQuery = useQuery({
    queryKey: ["month-booking", month],
    queryFn: () => monthBookingApi.month(month),
  });
  const configQuery = useQuery({ queryKey: ["shop-config"], queryFn: shopConfigApi.get });
  const { activeServices } = useServices();

  const allPets = useMemo(() => monthQuery.data?.pets ?? [], [monthQuery.data]);
  // Las que tienen fechas en el borrador se ven siempre, aunque no les toque.
  const pets = useMemo(() => {
    const drafted = new Set(entries.map((e) => e.petId));
    return showAll ? allPets : allPets.filter((p) => p.dueThisMonth || drafted.has(p.petId));
  }, [allPets, entries, showAll]);
  const hiddenCount = allPets.length - pets.length;

  const book = useMutation({
    mutationFn: monthBookingApi.book,
    onSuccess: (report: MonthBookingReport) => {
      setEntries((current) => applyResults(current, report.results));
      setOutcome({ created: report.created, failed: report.failed });
      void queryClient.invalidateQueries({ queryKey: ["month-booking"] });
      void queryClient.invalidateQueries({ queryKey: ["appointments"] });
    },
  });

  const items = toBatchItems(entries);
  const openWeekdays = configQuery.data?.openWeekdays;
  // El mínimo del date picker: hoy, o el 1 del mes si el mes es futuro.
  const start = monthQuery.data?.start;
  const minDate = start && start > todayIso ? start : todayIso;

  function changeMonth(delta: number) {
    setMonth((m) => shiftMonth(m, delta));
    setEntries([]);
    setOutcome(null);
    book.reset();
  }

  function addEntry(pet: MonthBookingPet) {
    nextKey.current += 1;
    // La clave se fija acá: el updater corre después, cuando la ref ya cambió.
    const key = `e${nextKey.current}`;
    setEntries((current) => [...current, { key, petId: pet.petId, date: "", serviceId: "" }]);
  }

  function updateEntry(key: string, patch: Partial<Pick<DraftEntry, "date" | "serviceId">>) {
    // Al corregir una fecha que falló, su motivo deja de aplicar.
    setEntries((current) =>
      current.map((e) => (e.key === key ? { ...e, ...patch, error: undefined } : e)),
    );
  }

  function removeEntry(key: string) {
    setEntries((current) => current.filter((e) => e.key !== key));
  }

  /** Aviso en vivo para una fecha: día cerrado o fuera del día fijo. */
  function warningFor(entry: DraftEntry, pet: MonthBookingPet): string | null {
    if (!entry.date) return null;
    if (openWeekdays && !isOpenDayISO(entry.date, openWeekdays)) {
      return closedDayMessage(entry.date);
    }
    return fixedDayWarning(entry.date, pet.fixedVisitDay);
  }

  return {
    month,
    changeMonth,
    showAll,
    setShowAll,
    pets,
    hiddenCount,
    loading: monthQuery.isPending,
    loadError: monthQuery.isError,
    reload: () => void monthQuery.refetch(),
    services: activeServices,
    minDate,
    maxDate: monthQuery.data?.end,
    entriesFor: (petId: string) => entries.filter((e) => e.petId === petId),
    addEntry,
    updateEntry,
    removeEntry,
    warningFor,
    isClosedDay: (iso: string) => Boolean(openWeekdays && !isOpenDayISO(iso, openWeekdays)),
    readyCount: items.length,
    submit: () => {
      setOutcome(null);
      book.mutate(items);
    },
    submitting: book.isPending,
    submitError: book.isError ? translateApiError(book.error) : null,
    outcome,
  };
}
