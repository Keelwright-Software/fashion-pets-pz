"use client";

import { useState } from "react";
import Link from "next/link";

import {
  AggressiveBadge,
  FrequencyBadge,
  IncompleteBadge,
  LocationMissingBadge,
  PickupBadge,
  SizeBadge,
} from "@/modules/shared/components/Badge";
import { formatDateShort } from "@/modules/shared/lib/date-utils";
import { DAY_LABEL } from "@/modules/shared/lib/labels";
import { isInServiceArea } from "@/modules/shared/lib/maps-links";
import { deletePetConsequences, lastAppointmentLabel } from "@/modules/shared/lib/pet-history";
import { isIncomplete } from "@/modules/shared/lib/selectors";
import { AppointmentDetailModal } from "@/modules/shared/components/AppointmentDetailModal";
import { AppointmentForm } from "@/modules/shared/components/AppointmentForm";
import { ErrorModal } from "@/modules/shared/components/ErrorModal";
import { Modal, ModalHeader } from "@/modules/shared/components/Modal";
import { PawPrintsSpinner } from "@/modules/shared/components/PawPrintsSpinner";
import { WalkingDogLoader } from "@/modules/shared/components/WalkingDogLoader";
import { WarningIcon } from "@/modules/shared/components/WarningIcon";
import { WhatsAppButton } from "@/modules/shared/components/WhatsAppButton";
import type { Appointment, Pet } from "@/modules/shared/types";

import { OwnerForm } from "./OwnerForm";
import { PetForm } from "./PetForm";
import { PetRescheduleModal } from "./PetRescheduleModal";
import { useDeleteOwner } from "./hooks/useDeleteOwner";
import { useDeletePet } from "./hooks/useDeletePet";
import { useOwnerDetail } from "./hooks/useOwnerDetail";
import { useServices } from "@/modules/shared/hooks/useServices";

// Puerto de "Ficha del Dueño" (renderOwnerDetail() en app.js).
export function OwnerDetail({ ownerId }: { ownerId: string }) {
  const {
    owner,
    pets,
    todayIso,
    upcoming,
    whatsApp,
    loading,
    notFound,
    error,
    openAppointmentId,
    openAppointment,
    closeAppointment,
  } = useOwnerDetail(ownerId);
  const [editingOwner, setEditingOwner] = useState(false);
  const [petModal, setPetModal] = useState<"new" | Pet | null>(null);
  // Después de cambiar la frecuencia: vista previa de re-programar sus citas.
  const [reschedulePet, setReschedulePet] = useState<Pet | null>(null);
  const [editingAppointment, setEditingAppointment] = useState<Appointment | null>(null);
  const deletePet = useDeletePet();
  const { servicesById } = useServices();
  const deleteOwner = useDeleteOwner(ownerId);

  if (loading) {
    return (
      <section className="screen" data-screen="owner-detail">
        <WalkingDogLoader />
      </section>
    );
  }

  if (notFound || (!owner && !error)) {
    return (
      <section className="screen" data-screen="owner-detail">
        <div className="screen-header">
          <Link href="/owners" className="btn btn-ghost btn-sm">
            ← Dueños
          </Link>
        </div>
        <div className="empty-state">Dueño no encontrado.</div>
      </section>
    );
  }

  if (error || !owner) {
    return (
      <section className="screen" data-screen="owner-detail">
        <div className="screen-header">
          <Link href="/owners" className="btn btn-ghost btn-sm">
            ← Dueños
          </Link>
        </div>
        <div className="empty-state">
          <span className="empty-state-icon">
            <WarningIcon size={32} />
          </span>
          {error}
        </div>
      </section>
    );
  }

  return (
    <section className="screen" data-screen="owner-detail">
      <div className="screen-header">
        <Link href="/owners" className="btn btn-ghost btn-sm">
          ← Dueños
        </Link>
      </div>

      <div className="owner-detail-grid">
        <div className="card">
          <div className="section-head">
            <h2 className="text-h2">{owner.name}</h2>
            <div className="inline-actions inline-actions-tight">
              <button className="btn btn-text btn-sm" onClick={() => setEditingOwner(true)}>
                Editar
              </button>
              <button className="btn btn-text btn-sm pet-card-delete" onClick={deleteOwner.ask}>
                Eliminar
              </button>
            </div>
          </div>
          <p className="text-small">{owner.phone}</p>
          <p className="text-small">
            {owner.address ||
              (owner.lat != null ? "Punto marcado en el mapa" : "Sin dirección registrada")}
          </p>
          {owner.address && !isInServiceArea(owner) ? (
            <p className="text-small text-warning">
              No se pudo ubicar esta dirección en Costa Rica: agregale el distrito o una referencia
              para que entre en la ruta de pickups.
            </p>
          ) : null}
          <p className="text-small">
            Día fijo de visita:{" "}
            {owner.fixedVisitDay ? DAY_LABEL[owner.fixedVisitDay] : "Sin preferencia"}
          </p>
          <WhatsAppButton result={whatsApp} label="Enviar por WhatsApp (todas las próximas)" />
          {upcoming.length ? (
            <>
              <h3 className="text-h3 mt-4">Próximas citas</h3>
              {upcoming.map((a) => (
                <div
                  className="data-row data-row-compact"
                  key={a.id}
                  onClick={() => openAppointment(a.id)}
                >
                  <span className="text-small">
                    {a.pet.name} · {formatDateShort(a.date)} {a.startTime}
                  </span>
                </div>
              ))}
            </>
          ) : (
            <p className="text-small mt-4">Sin próximas citas.</p>
          )}
        </div>

        <div>
          <div className="section-head mb-3">
            <h2 className="text-h2">Mascotas</h2>
            <button className="btn btn-primary btn-sm" onClick={() => setPetModal("new")}>
              + Agregar mascota
            </button>
          </div>
          <div className="data-table">
            {pets.length === 0 ? (
              <div className="empty-state">Sin mascotas todavía.</div>
            ) : (
              pets.map((p) => {
                // Ubicación propia (texto o punto) o, si no tiene, la del dueño.
                const place = p.locationAddress || p.lat != null ? p : owner;
                const placeText = place === p ? p.locationAddress : owner.address;
                const resolvedLocation =
                  placeText || (place.lat != null ? "punto marcado en el mapa" : null);
                const locationMissing = p.needsPickup && !resolvedLocation;
                // La ubicación que se usa no quedó en Costa Rica: el geocoding
                // al guardar no la encontró, o solo la encontró afuera (Épica 6).
                const notOnMap =
                  p.needsPickup && Boolean(resolvedLocation) && !isInServiceArea(place);
                return (
                  <div className="card pet-card" key={p.id}>
                    <div className="pet-card-main">
                      <strong>{p.name}</strong>
                      <span className="text-small">{p.breed}</span>
                      <span className="text-small">
                        Ubicación: {resolvedLocation || "Sin ubicación"}
                      </span>
                      <span className="text-small">
                        {lastAppointmentLabel(p.lastAppointmentDate, todayIso)}
                      </span>
                      {notOnMap ? (
                        <span className="text-small text-warning">
                          No se pudo ubicar en el mapa — revisá la dirección.
                        </span>
                      ) : null}
                      <div className="badge-row">
                        <SizeBadge size={p.size} />
                        {p.isAggressive ? <AggressiveBadge /> : null}
                        {p.needsPickup ? <PickupBadge /> : null}
                        {isIncomplete(p) ? <IncompleteBadge /> : null}
                        {locationMissing ? <LocationMissingBadge /> : null}
                        {p.groomingFrequency ? (
                          <FrequencyBadge frequency={p.groomingFrequency} />
                        ) : null}
                        {(p.serviceFrequencies ?? []).map((f) => (
                          <FrequencyBadge
                            key={f.serviceId}
                            frequency={f.frequency}
                            service={servicesById.get(f.serviceId)?.name ?? "Servicio"}
                          />
                        ))}
                      </div>
                    </div>
                    <div className="pet-card-actions">
                      <button className="btn btn-ghost btn-sm" onClick={() => setPetModal(p)}>
                        Editar
                      </button>
                      <button
                        className="btn btn-text btn-sm pet-card-delete"
                        onClick={() => deletePet.ask(p)}
                      >
                        Eliminar
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {openAppointmentId ? (
        <AppointmentDetailModal
          appointmentId={openAppointmentId}
          onClose={closeAppointment}
          onEdit={(appt) => {
            closeAppointment();
            setEditingAppointment(appt);
          }}
        />
      ) : null}

      {editingAppointment ? (
        <AppointmentForm
          appointment={editingAppointment}
          onClose={() => setEditingAppointment(null)}
        />
      ) : null}

      {editingOwner && (
        <OwnerForm owner={owner} existingOwners={[]} onClose={() => setEditingOwner(false)} />
      )}
      {deleteOwner.asking ? (
        <Modal onClose={deleteOwner.cancel} blocking={deleteOwner.deleting}>
          <ModalHeader title={`¿Eliminar a ${owner.name}?`} />
          <p className="modal-body-text">{deleteOwnerConsequences(pets)} No se puede deshacer.</p>
          <div className="modal-actions">
            <button
              className="btn btn-ghost"
              onClick={deleteOwner.cancel}
              disabled={deleteOwner.deleting}
            >
              Cancelar
            </button>
            <button
              className={`btn btn-destructive ${deleteOwner.deleting ? "btn-loading" : ""}`}
              onClick={deleteOwner.confirm}
              disabled={deleteOwner.deleting}
            >
              {deleteOwner.deleting ? <PawPrintsSpinner /> : "Eliminar"}
            </button>
          </div>
        </Modal>
      ) : null}
      {deleteOwner.error ? (
        <ErrorModal
          title="No se pudo eliminar"
          message={deleteOwner.error}
          onClose={deleteOwner.clearError}
        />
      ) : null}
      {deletePet.pending ? (
        <Modal onClose={deletePet.cancel} blocking={deletePet.deleting}>
          <ModalHeader title={`¿Eliminar a ${deletePet.pending.name}?`} />
          <p className="modal-body-text">
            Para una mascota cargada dos veces o que falleció.{" "}
            {deletePetConsequences(deletePet.pending)} Se quita también de la lista de espera. No se
            puede deshacer.
          </p>
          <div className="modal-actions">
            <button
              className="btn btn-ghost"
              onClick={deletePet.cancel}
              disabled={deletePet.deleting}
            >
              Cancelar
            </button>
            <button
              className={`btn btn-destructive ${deletePet.deleting ? "btn-loading" : ""}`}
              onClick={deletePet.confirm}
              disabled={deletePet.deleting}
            >
              {deletePet.deleting ? <PawPrintsSpinner /> : "Eliminar"}
            </button>
          </div>
        </Modal>
      ) : null}
      {deletePet.error ? (
        <ErrorModal
          title="No se pudo eliminar"
          message={deletePet.error}
          onClose={deletePet.clearError}
        />
      ) : null}
      {petModal && (
        <PetForm
          pet={petModal === "new" ? null : petModal}
          owner={owner}
          existingPets={pets}
          onSaved={(saved, { reschedule }) => {
            if (reschedule) setReschedulePet(saved);
          }}
          onClose={() => setPetModal(null)}
        />
      )}
      {reschedulePet && (
        <PetRescheduleModal
          petId={reschedulePet.id}
          petName={reschedulePet.name}
          onClose={() => setReschedulePet(null)}
        />
      )}
    </section>
  );
}

// Lo que se va con el dueño: sus mascotas y, con ellas, sus citas y su lugar
// en la lista de espera.
function deleteOwnerConsequences(pets: Pet[]): string {
  if (pets.length === 0) return "No tiene mascotas.";
  const names = pets.map((p) => p.name).join(", ");
  const appointments = pets.reduce((sum, p) => sum + (p.appointmentCount ?? 0), 0);
  const petsText =
    pets.length === 1
      ? `También se borra su mascota (${names})`
      : `También se borran sus ${pets.length} mascotas (${names})`;
  const apptText =
    appointments === 0 ? "" : appointments === 1 ? ", 1 cita" : `, ${appointments} citas`;
  return `${petsText}${apptText} y su lugar en la lista de espera.`;
}
