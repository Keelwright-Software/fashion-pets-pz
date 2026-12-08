"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import {
  AggressiveBadge,
  ExceptionBadge,
  PickupBadge,
  ServiceBadge,
  SizeBadge,
  StatusBadge,
} from "./Badge";
import { formatDateLong } from "../lib/date-utils";
import { Modal, ModalHeader } from "./Modal";
import { MapPinIcon } from "./MapPinIcon";
import { PawPrintsSpinner } from "./PawPrintsSpinner";
import { WalkingDogLoader } from "./WalkingDogLoader";
import { WarningIcon } from "./WarningIcon";
import { WhatsAppButton } from "./WhatsAppButton";
import { appointmentsApi } from "../lib/appointments-api";
import { announceVacatedSlot } from "../lib/vacated-slot";
import { useAppointmentDetailModal } from "../hooks/useAppointmentDetailModal";
import type { Appointment } from "../types";

interface AppointmentDetailModalProps {
  appointmentId: string;
  onClose: () => void;
  onEdit?: (appt: Appointment) => void;
}

// Puerto de openAppointmentDetail(), ahora contra la API real — ver
// useAppointmentDetailModal.ts para el detalle de las 3 queries encadenadas
// y cómo distinguen "no existe" de "error de red" por sección.
export function AppointmentDetailModal({
  appointmentId,
  onClose,
  onEdit,
}: AppointmentDetailModalProps) {
  const queryClient = useQueryClient();
  const {
    loading,
    notFound,
    loadError,
    appt,
    pet,
    owner,
    ownerSectionError,
    loc,
    serviceName,
    closedDayWarning,
    whatsApp,
    goToOwner,
    goesWith,
    companionAppts,
    companionApptNames,
  } = useAppointmentDetailModal(appointmentId, onClose);

  // Cancelar a la pareja es opt-in (a diferencia de mover): cancelar es
  // destructivo y los dueños pueden ser distintos.
  const [cancelCompanions, setCancelCompanions] = useState(false);

  const cancelMutation = useMutation({
    mutationFn: async () => {
      const cancelled = [await appointmentsApi.cancel(appointmentId)];
      if (cancelCompanions) {
        for (const c of companionAppts) cancelled.push(await appointmentsApi.cancel(c.id));
      }
      return cancelled;
    },
    onSuccess: () => {
      // HU-5.2: el lugar que deja libre se ofrece a la lista de espera.
      if (appt) announceVacatedSlot(appt);
      if (cancelCompanions) companionAppts.forEach(announceVacatedSlot);
      onClose();
    },
    // Si falla la de la pareja, la principal ya quedó cancelada: el refetch lo muestra.
    onSettled: () => void queryClient.invalidateQueries({ queryKey: ["appointments"] }),
  });

  if (loading) {
    return (
      <Modal onClose={onClose}>
        <ModalHeader title="Detalle de cita" onClose={onClose} />
        <WalkingDogLoader />
      </Modal>
    );
  }

  if (notFound) {
    return (
      <Modal onClose={onClose}>
        <ModalHeader title="Detalle de cita" onClose={onClose} />
        <p className="modal-body-text">Esta cita ya no existe.</p>
      </Modal>
    );
  }

  if (loadError || !appt || !pet) {
    return (
      <Modal onClose={onClose}>
        <ModalHeader title="Detalle de cita" onClose={onClose} />
        <div className="empty-state">
          <span className="empty-state-icon">
            <WarningIcon size={32} />
          </span>
          No se pudo cargar la cita.
        </div>
      </Modal>
    );
  }

  return (
    <Modal onClose={onClose}>
      <ModalHeader title="Detalle de cita" onClose={onClose} />
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
        <StatusBadge status={appt.status} />
        <ServiceBadge name={serviceName} />
        <SizeBadge size={pet.size} />
        {pet.isAggressive ? <AggressiveBadge /> : null}
        {pet.needsPickup ? <PickupBadge /> : null}
        {appt.flaggedReason ? <ExceptionBadge /> : null}
      </div>
      <p>
        <strong>{pet.name}</strong> · dueño/a{" "}
        {ownerSectionError ? (
          <span className="text-small">no se pudo cargar</span>
        ) : owner ? (
          <a
            href={`/owners/${owner.id}`}
            onClick={(e) => {
              e.preventDefault();
              goToOwner();
            }}
          >
            {owner.name}
          </a>
        ) : null}
      </p>
      <p className="text-small">
        {formatDateLong(appt.date)} · {appt.startTime} ({appt.durationMinutes} min)
        {appt.source === "auto_scheduled" ? " · Origen: automática" : null}
      </p>
      {goesWith ? <p className="text-small">Va junto con {goesWith}.</p> : null}
      {appt.flaggedReason ? <p className="text-small">{appt.flaggedReason}</p> : null}
      {closedDayWarning ? (
        <p className="text-small" role="alert" style={{ color: "var(--color-danger)" }}>
          {closedDayWarning}
        </p>
      ) : null}
      {pet.needsPickup ? (
        <p className="text-small" style={{ display: "flex", alignItems: "center", gap: "4px" }}>
          <MapPinIcon size={14} /> {loc?.address || "Ubicación faltante"}
        </p>
      ) : null}
      <WhatsAppButton result={whatsApp} label="Enviar por WhatsApp" />
      {cancelMutation.isError ? (
        <p className="text-small" style={{ color: "var(--color-danger)" }}>
          No se pudo cancelar la cita. Probá de nuevo.
        </p>
      ) : null}
      {appt.status === "scheduled" && companionAppts.length > 0 ? (
        <label className="checkbox-field">
          <input
            type="checkbox"
            checked={cancelCompanions}
            onChange={(e) => setCancelCompanions(e.target.checked)}
            disabled={cancelMutation.isPending}
          />
          Al cancelar, cancelar también {companionAppts.length === 1 ? "la cita" : "las citas"} de{" "}
          {companionApptNames} de este día
        </label>
      ) : null}
      <div className="modal-actions">
        {appt.status === "scheduled" ? (
          <>
            {onEdit ? (
              <button className="btn btn-secondary" onClick={() => onEdit(appt)}>
                Editar / Reprogramar
              </button>
            ) : null}
            <button
              className="btn btn-destructive"
              onClick={() => cancelMutation.mutate()}
              disabled={cancelMutation.isPending}
            >
              {cancelMutation.isPending ? <PawPrintsSpinner /> : "Cancelar cita"}
            </button>
          </>
        ) : null}
        <button className="btn btn-ghost" onClick={onClose}>
          Cerrar
        </button>
      </div>
    </Modal>
  );
}
