"use client";

import { useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { TODAY_ISO } from "@/modules/shared/lib/mock-data";
import { translateApiError } from "@/modules/shared/lib/api-errors";
import { appointmentsApi } from "@/modules/shared/lib/appointments-api";
import { pointChange, toMapPoint, type MapPoint } from "@/modules/shared/lib/map-point";
import { petFormSchema, type PetFormValues } from "@/modules/shared/lib/pet-schema";
import { isGroomingUnit, sameFrequency } from "@/modules/shared/lib/grooming-frequency";
import { petsApi, type PetInput } from "@/modules/shared/lib/pets-api";
import { useServices } from "@/modules/shared/hooks/useServices";
import type { GroomingFrequency, Pet, PetSize, ServiceFrequency } from "@/modules/shared/types";

type Stage = "form" | "aggressive-confirm" | "duplicate-name" | "frequency-conflict";

interface UsePetFormArgs {
  pet?: Pet | null;
  ownerId: string;
  // Todas las mascotas de este dueño (useOwnerDetail ya las trae completas,
  // sin paginar) — a diferencia del duplicate-check de useOwnerForm, acá no
  // hay caveat de "solo la página cargada".
  existingPets: Pet[];
  onSaved?: (pet: Pet) => void;
  onClose: () => void;
}

// Marca un fallo de cancelación parcial al "regenerar" — distinto de un
// error de guardado normal, así onError puede armar un mensaje específico
// en vez del genérico de translateApiError().
class PartialCancelError extends Error {
  constructor(
    public readonly failed: number,
    public readonly total: number,
  ) {
    super(`PARTIAL_CANCEL:${failed}/${total}`);
  }
}

export function usePetForm({
  pet = null,
  ownerId,
  existingPets,
  onSaved,
  onClose,
}: UsePetFormArgs) {
  const editing = pet != null;
  const queryClient = useQueryClient();
  const idempotencyKey = useRef(crypto.randomUUID()).current;
  const initialPoint = pet ? toMapPoint(pet) : null;

  const {
    register,
    control,
    handleSubmit,
    getValues,
    setValue,
    watch,
    formState: { errors },
  } = useForm<PetFormValues>({
    resolver: zodResolver(petFormSchema),
    defaultValues: {
      name: pet?.name ?? "",
      breed: pet?.breed ?? "",
      size: pet?.size ?? "",
      isAggressive: pet?.isAggressive ?? false,
      needsPickup: pet?.needsPickup ?? false,
      hasOwnLocation: pet != null && (!!pet.locationAddress || pet.lat != null),
      locationAddress: pet?.locationAddress ?? "",
      point: initialPoint,
      groomingEvery: pet?.groomingFrequency ? String(pet.groomingFrequency.every) : "",
      groomingUnit: pet?.groomingFrequency?.unit ?? "",
      serviceFreq: Object.fromEntries(
        (pet?.serviceFrequencies ?? []).map((f) => [
          f.serviceId,
          { every: String(f.frequency.every), unit: f.frequency.unit },
        ]),
      ),
      avgServiceDuration: pet?.avgServiceDuration != null ? String(pet.avgServiceDuration) : "",
      lastVisitDate: "",
    },
  });

  // Los servicios activos se muestran en el formulario; las frecuencias de
  // uno desactivado se conservan tal cual (no se ven, no se borran).
  const { activeServices } = useServices();
  const [error, setError] = useState<string | null>(null);
  const [stage, setStage] = useState<Stage>("form");
  const [futureAppointmentCount, setFutureAppointmentCount] = useState(0);
  const [checkingConflict, setCheckingConflict] = useState(false);
  const [duplicateName, setDuplicateName] = useState<string | null>(null);
  const [pendingValues, setPendingValues] = useState<PetFormValues | null>(null);

  function buildInput(values: PetFormValues): PetInput {
    return {
      ownerId,
      name: values.name.trim(),
      breed: values.breed.trim(),
      size: values.size as PetSize,
      isAggressive: values.isAggressive,
      needsPickup: values.needsPickup,
      // Sin ubicación propia: se borran dirección y punto, y la mascota pasa
      // a usar la del dueño.
      locationAddress: values.hasOwnLocation ? values.locationAddress.trim() || null : null,
      locationPoint: pointChange(initialPoint, values.hasOwnLocation ? values.point : null),
      groomingFrequency: toFrequency(values),
      serviceFrequencies: toServiceFrequencies(
        values,
        pet,
        activeServices.map((s) => s.id),
      ),
      avgServiceDuration: values.avgServiceDuration ? Number(values.avgServiceDuration) : null,
      lastVisitDate: values.lastVisitDate || undefined,
    };
  }

  const mutation = useMutation({
    mutationFn: async ({
      input,
      cancelFutureAppointments,
    }: {
      input: PetInput;
      cancelFutureAppointments: boolean;
    }) => {
      if (cancelFutureAppointments && pet) {
        const appts = await appointmentsApi.list();
        const future = appts.filter(
          (a) => a.petId === pet.id && a.status === "scheduled" && a.date >= TODAY_ISO,
        );
        const results = await Promise.allSettled(future.map((a) => appointmentsApi.cancel(a.id)));
        const failed = results.filter((r) => r.status === "rejected").length;
        if (failed > 0) {
          throw new PartialCancelError(failed, future.length);
        }
      }
      return editing ? petsApi.update(pet.id, input) : petsApi.create(input, idempotencyKey);
    },
    onSuccess: (saved) => {
      void queryClient.invalidateQueries({ queryKey: ["owners"] });
      void queryClient.invalidateQueries({ queryKey: ["pets", { ownerId }] });
      // La última cita se guarda como cita: refresca agenda y próximas citas.
      void queryClient.invalidateQueries({ queryKey: ["appointments"] });
      onSaved?.(saved);
      onClose();
      setStage("form");
    },
    onError: (err: unknown) => {
      if (err instanceof PartialCancelError) {
        setError(
          `Se cancelaron ${err.failed} de ${err.total} citas futuras y la frecuencia no se guardó. ` +
            `Revisá las citas de ${pet?.name ?? "la mascota"} manualmente antes de reintentar.`,
        );
      } else {
        setError(translateApiError(err));
      }
      setStage("form");
    },
  });

  function toggleAggressive(checked: boolean) {
    if (checked) {
      setStage("aggressive-confirm");
      return;
    }
    setValue("isAggressive", false);
  }

  function confirmAggressive() {
    setValue("isAggressive", true);
    setStage("form");
  }

  function cancelAggressive() {
    setStage("form");
  }

  async function proceedAfterDuplicateCheck(values: PetFormValues) {
    setError(null);
    const input = buildInput(values);
    const frequencyChanged =
      editing && !sameFrequency(pet.groomingFrequency, input.groomingFrequency);

    if (!frequencyChanged) {
      mutation.mutate({ input, cancelFutureAppointments: false });
      return;
    }

    setCheckingConflict(true);
    try {
      const appts = await appointmentsApi.list();
      const future = appts.filter(
        (a) => a.petId === pet.id && a.status === "scheduled" && a.date >= TODAY_ISO,
      );
      if (future.length > 0) {
        setFutureAppointmentCount(future.length);
        setStage("frequency-conflict");
        return;
      }
    } catch (err) {
      setError(translateApiError(err));
      return;
    } finally {
      setCheckingConflict(false);
    }

    mutation.mutate({ input, cancelFutureAppointments: false });
  }

  async function onValid(values: PetFormValues) {
    const trimmedName = values.name.trim().toLowerCase();
    const dup = existingPets.find(
      (p) => p.id !== pet?.id && p.name.trim().toLowerCase() === trimmedName,
    );
    if (dup) {
      setPendingValues(values);
      setDuplicateName(dup.name);
      setStage("duplicate-name");
      return;
    }
    await proceedAfterDuplicateCheck(values);
  }

  function cancelDuplicateName() {
    setPendingValues(null);
    setDuplicateName(null);
    setStage("form");
  }

  async function confirmDuplicateName() {
    setStage("form");
    if (pendingValues) {
      await proceedAfterDuplicateCheck(pendingValues);
    }
    setPendingValues(null);
    setDuplicateName(null);
  }

  // setStage("form") antes de mutate() (no en onSuccess/onError) para que el
  // botón "Guardar" del form base — ya cableado a submitting/PawPrintsSpinner
  // — se haga cargo del feedback visual apenas se elige una opción acá, en
  // vez de dejar este modal de conflicto sin ningún indicio de que ya está
  // guardando (mismo patrón que confirmDuplicateName).
  function keepAppointments() {
    setStage("form");
    mutation.mutate({ input: buildInput(getValues()), cancelFutureAppointments: false });
  }

  function regenerateAppointments() {
    setStage("form");
    mutation.mutate({ input: buildInput(getValues()), cancelFutureAppointments: true });
  }

  function setFrequency(frequency: GroomingFrequency | null) {
    setValue("groomingEvery", frequency ? String(frequency.every) : "", { shouldValidate: true });
    setValue("groomingUnit", frequency?.unit ?? "", { shouldValidate: true });
  }

  function setPoint(point: MapPoint | null) {
    setValue("point", point, { shouldValidate: true });
  }

  return {
    editing,
    register,
    control,
    errors,
    setValue,
    hasOwnLocation: watch("hasOwnLocation"),
    point: watch("point"),
    setPoint,
    name: watch("name"),
    isAggressive: watch("isAggressive"),
    toggleAggressive,
    frequency: toFrequency(watch()),
    groomingEvery: watch("groomingEvery"),
    setFrequency,
    activeServices,
    size: watch("size") as PetSize | "",
    serviceFreq: watch("serviceFreq"),
    // Incompleta para agendar: no va a ningún servicio, o va a Grooming
    // completo sin duración promedio.
    incomplete:
      (!watch("groomingUnit") &&
        toServiceFrequencies(
          watch(),
          pet,
          activeServices.map((s) => s.id),
        ).length === 0) ||
      (!!watch("groomingUnit") && !watch("avgServiceDuration")),
    submitting: mutation.isPending || checkingConflict,
    error,
    clearError: () => setError(null),
    stage,
    confirmAggressive,
    cancelAggressive,
    duplicateName,
    cancelDuplicateName,
    confirmDuplicateName,
    futureAppointmentCount,
    keepAppointments,
    regenerateAppointments,
    cancelFrequencyConflict: () => setStage("form"),
    handleSubmit: handleSubmit(onValid),
  };
}

/** Unidad vacía (o número inválido) = sin definir. El schema ya validó el número. */
function toFrequency(
  values: Pick<PetFormValues, "groomingEvery" | "groomingUnit">,
): GroomingFrequency | null {
  const every = Number(values.groomingEvery);
  if (!isGroomingUnit(values.groomingUnit) || !Number.isInteger(every) || every < 1) return null;
  return { every, unit: values.groomingUnit };
}

/**
 * Frecuencias por servicio del catálogo para guardar: las del formulario con
 * unidad elegida, más las de servicios que el formulario no muestra
 * (desactivados), que se conservan.
 */
function toServiceFrequencies(
  values: Pick<PetFormValues, "serviceFreq">,
  pet: Pet | null,
  shownIds: readonly string[],
): ServiceFrequency[] {
  const fromForm = Object.entries(values.serviceFreq ?? {}).flatMap(([serviceId, f]) => {
    const frequency = toFrequency({ groomingEvery: f.every ?? "", groomingUnit: f.unit ?? "" });
    return frequency ? [{ serviceId, frequency }] : [];
  });
  const hidden = (pet?.serviceFrequencies ?? []).filter(
    (f) => !shownIds.includes(f.serviceId) && !fromForm.some((x) => x.serviceId === f.serviceId),
  );
  return [...fromForm, ...hidden];
}
