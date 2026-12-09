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
  matchesSearch,
  shiftMonth,
  toBatchItems,
  type DraftEntry,
} from "../lib/month-booking";

/** Cuántas mascotas para agregar se ofrecen como máximo por búsqueda. */
const MAX_ADDABLE = 8;
/** Letras mínimas para ofrecer mascotas que no están en la lista. */
const MIN_ADD_SEARCH = 2;

/** Lo que el último envío dejó: cuántas se agendaron y cuántas no. */
interface Outcome {
  created: number;
  failed: number;
}

export function useMonthBooking() {
  const queryClient = useQueryClient();
  const todayIso = toISODate(new Date());
  const [month, setMonth] = useState(todayIso.slice(0, 7));
  const [search, setSearch] = useState("");
  // Mascotas que el Admin sumó a mano: quedan en la lista aunque no tengan fecha.
  const [added, setAdded] = useState<ReadonlySet<string>>(new Set());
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
  // La lista del mes: a las que les toca, más las que tienen fechas en el
  // borrador o se agregaron a mano. La búsqueda la filtra y además ofrece
  // agregar las que coinciden pero no están.
  const listed = useMemo(() => {
    // Las agregadas a mano van arriba (la última primero), para verlas al agregarlas.
    const drafted = new Set(entries.map((e) => e.petId));
    const byId = new Map(allPets.map((p) => [p.petId, p]));
    const top = [...added].reverse().flatMap((id) => byId.get(id) ?? []);
    const rest = allPets.filter(
      (p) => !added.has(p.petId) && (p.dueThisMonth || drafted.has(p.petId)),
    );
    return [...top, ...rest];
  }, [allPets, entries, added]);
  const pets = useMemo(() => listed.filter((p) => matchesSearch(p, search)), [listed, search]);
  const addable = useMemo(() => {
    if (search.trim().length < MIN_ADD_SEARCH) return [];
    const inList = new Set(listed.map((p) => p.petId));
    return allPets
      .filter((p) => !inList.has(p.petId) && matchesSearch(p, search))
      .slice(0, MAX_ADDABLE);
  }, [allPets, listed, search]);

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
    setAdded(new Set());
    setSearch("");
    setOutcome(null);
    book.reset();
  }

  /** Suma a la lista una mascota a la que no le toca, con una fecha para elegir. */
  function addPet(pet: MonthBookingPet) {
    setAdded((current) => new Set(current).add(pet.petId));
    addEntry(pet);
    setSearch("");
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
    search,
    setSearch,
    pets,
    listedCount: listed.length,
    addable,
    canSearchToAdd: search.trim().length >= MIN_ADD_SEARCH,
    addPet,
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
