"use client";

import { ErrorModal } from "@/modules/shared/components/ErrorModal";
import { Modal, ModalHeader } from "@/modules/shared/components/Modal";
import { IncompleteBadge } from "@/modules/shared/components/Badge";
import { LocationPicker } from "@/modules/shared/components/LocationPicker";
import { PawPrintsSpinner } from "@/modules/shared/components/PawPrintsSpinner";
import {
  FREQUENCY_PRESETS,
  GROOMING_UNITS,
  frequencyLabel,
  sameFrequency,
  unitLabel,
} from "@/modules/shared/lib/grooming-frequency";
import { toISODate } from "@/modules/shared/lib/date-utils";
import { lastAppointmentLabel } from "@/modules/shared/lib/pet-history";
import { FULL_GROOM_LABEL, SIZE_LABEL } from "@/modules/shared/lib/labels";
import { durationFor } from "@/modules/shared/lib/service-catalog";
import type { Owner, Pet, PetSize } from "@/modules/shared/types";

import { usePetForm } from "./hooks/usePetForm";
import { FormDatePicker } from "@/modules/shared/components/FormDatePicker";

interface PetFormProps {
  pet?: Pet | null;
  owner: Owner;
  existingPets: Pet[];
  onSaved?: (pet: Pet, options: { reschedule: boolean }) => void;
  onClose: () => void;
}

const SIZE_OPTIONS: PetSize[] = ["small", "medium", "extra_large"];

// Puerto de openPetForm() (docs/prototype/app.js:762-860) — form de
// creación/edición de mascota, con la confirmación de "es agresivo", el
// aviso de nombre duplicado y el conflicto de frecuencia con citas futuras
// (HU-1.3).
export function PetForm({ pet = null, owner, existingPets, onSaved, onClose }: PetFormProps) {
  const {
    editing,
    register,
    errors,
    hasOwnLocation,
    point,
    setPoint,
    name,
    isAggressive,
    toggleAggressive,
    frequency,
    setFrequency,
    groomingEvery,
    activeServices,
    size,
    serviceFreq,
    incomplete,
    submitting,
    error,
    clearError,
    stage,
    confirmAggressive,
    cancelAggressive,
    duplicateName,
    cancelDuplicateName,
    confirmDuplicateName,
    futureAppointmentCount,
    keepAppointments,
    rescheduleAppointments,
    cancelFrequencyConflict,
    handleSubmit,
    control,
  } = usePetForm({ pet, ownerId: owner.id, existingPets, onSaved, onClose });
  const todayIso = toISODate(new Date());

  if (stage === "aggressive-confirm") {
    return (
      <Modal onClose={cancelAggressive} blocking>
        <ModalHeader title="Confirmar mascota agresiva" />
        <p className="modal-body-text">
          Vas a marcar esta mascota como agresiva. Esto agrega una nota visible de manejo especial
          en su ficha y en cada cita. ¿Confirmás?
        </p>
        <div className="modal-actions">
          <button className="btn btn-ghost" onClick={cancelAggressive}>
            Cancelar
          </button>
          <button className="btn btn-destructive" onClick={confirmAggressive}>
            Entendido, marcar como agresivo
          </button>
        </div>
      </Modal>
    );
  }

  if (stage === "duplicate-name") {
    return (
      <Modal onClose={cancelDuplicateName} blocking>
        <ModalHeader title="Posible mascota duplicada" />
        <p className="modal-body-text">
          Ya existe una mascota llamada <strong>{duplicateName}</strong> para este dueño. ¿Confirmás
          que es intencional?
        </p>
        <div className="modal-actions">
          <button className="btn btn-ghost" onClick={cancelDuplicateName}>
            Cancelar
          </button>
          <button className="btn btn-primary" onClick={confirmDuplicateName}>
            Guardar de todos modos
          </button>
        </div>
      </Modal>
    );
  }

  if (stage === "frequency-conflict") {
    const plural = futureAppointmentCount === 1 ? "" : "s";
    return (
      <Modal onClose={cancelFrequencyConflict} blocking>
        <ModalHeader title="¿Re-programar sus citas?" />
        <p className="modal-body-text">
          {name} tiene {futureAppointmentCount} cita{plural} futura{plural} armada{plural} con la
          frecuencia anterior. Podés re-programarlas con la nueva: se borran sus citas automáticas
          futuras y se vuelven a agendar en los días más cercanos con lugar. Antes de confirmar vas
          a ver la vista previa. Las citas cargadas a mano no se tocan.
        </p>
        <div className="modal-actions">
          <button className="btn btn-ghost" onClick={keepAppointments}>
            Solo guardar
          </button>
          <button className="btn btn-primary" onClick={rescheduleAppointments}>
            Guardar y re-programar sus citas
          </button>
        </div>
      </Modal>
    );
  }

  return (
    <>
      <Modal onClose={onClose}>
        <ModalHeader
          title={`${editing ? "Editar mascota" : "Agregar mascota"} — ${owner.name}`}
          onClose={onClose}
        />
        <form onSubmit={handleSubmit}>
          <div className="field-row">
            <div className={`field ${errors.name ? "has-error" : ""}`}>
              <label htmlFor="pf-name">Nombre</label>
              <input id="pf-name" {...register("name")} />
              <span className="error-msg">{errors.name?.message}</span>
            </div>
            <div className={`field ${errors.breed ? "has-error" : ""}`}>
              <label htmlFor="pf-breed">Raza</label>
              <input id="pf-breed" {...register("breed")} />
              <span className="error-msg">{errors.breed?.message}</span>
            </div>
          </div>
          <div className={`field ${errors.size ? "has-error" : ""}`}>
            <label htmlFor="pf-size">Tamaño</label>
            <select id="pf-size" {...register("size")}>
              <option value="">Seleccioná un tamaño…</option>
              {SIZE_OPTIONS.map((s) => (
                <option key={s} value={s}>
                  {SIZE_LABEL[s]}
                </option>
              ))}
            </select>
            <span className="error-msg">{errors.size?.message}</span>
          </div>
          <div className="checkbox-field">
            <input
              type="checkbox"
              id="pf-aggressive"
              checked={isAggressive}
              onChange={(e) => toggleAggressive(e.target.checked)}
            />
            <label htmlFor="pf-aggressive">Es agresivo</label>
          </div>
          <div className="checkbox-field">
            <input type="checkbox" id="pf-pickup" {...register("needsPickup")} />
            <label htmlFor="pf-pickup">Necesita pickup</label>
          </div>
          <div className="checkbox-field">
            <input type="checkbox" id="pf-own-location" {...register("hasOwnLocation")} />
            <label htmlFor="pf-own-location">Tiene ubicación propia</label>
          </div>
          {hasOwnLocation ? (
            <div className={`field ${errors.point ? "has-error" : ""}`}>
              <label htmlFor="pf-location">Referencia (opcional)</label>
              <input
                id="pf-location"
                {...register("locationAddress")}
                placeholder="Ej.: casa verde frente a la plaza"
              />
              <LocationPicker value={point} onChange={setPoint} error={errors.point?.message} />
            </div>
          ) : (
            <p className="text-small mb-4">
              Usa la ubicación del dueño: {ownerLocationLabel(owner)}
            </p>
          )}
          <h3 className="pet-services-title">Servicios y frecuencia</h3>
          <p className="pet-services-hint">
            Cada cuánto viene a cada servicio. «No va» si no lo usa: así Programar agenda la agenda
            como corresponde.
          </p>
          <fieldset className={`field freq-field ${errors.groomingEvery ? "has-error" : ""}`}>
            <legend>{FULL_GROOM_LABEL}</legend>
            <div className="freq-inputs">
              <span aria-hidden="true">Cada</span>
              <input
                type="number"
                id="pf-freq-every"
                aria-label="Cada cuántos"
                min={1}
                step={1}
                inputMode="numeric"
                {...register("groomingEvery")}
              />
              <select id="pf-freq-unit" aria-label="Unidad" {...register("groomingUnit")}>
                <option value="">No va</option>
                {GROOMING_UNITS.map((u) => (
                  <option key={u} value={u}>
                    {unitLabel(u, Number(groomingEvery) || 2)}
                  </option>
                ))}
              </select>
            </div>
            <div className="freq-presets" role="group" aria-label="Frecuencias comunes">
              {FREQUENCY_PRESETS.map((f) => (
                <button
                  key={`${f.every}-${f.unit}`}
                  type="button"
                  className="btn btn-ghost btn-sm"
                  aria-pressed={sameFrequency(frequency, f)}
                  onClick={() => setFrequency(f)}
                >
                  {frequencyLabel(f)}
                </button>
              ))}
            </div>
            <span className="error-msg">{errors.groomingEvery?.message}</span>
          </fieldset>
          {activeServices.map((s) => {
            const every = serviceFreq?.[s.id]?.every ?? "";
            const goes = !!serviceFreq?.[s.id]?.unit;
            const message = errors.serviceFreq?.[s.id]?.every?.message;
            return (
              <fieldset key={s.id} className={`field freq-field ${message ? "has-error" : ""}`}>
                <legend>{s.name}</legend>
                <div className="freq-inputs">
                  <span aria-hidden="true">Cada</span>
                  <input
                    type="number"
                    aria-label={`${s.name}: cada cuántos`}
                    min={1}
                    step={1}
                    inputMode="numeric"
                    {...register(`serviceFreq.${s.id}.every`)}
                  />
                  <select
                    aria-label={`${s.name}: unidad`}
                    {...register(`serviceFreq.${s.id}.unit`)}
                  >
                    <option value="">No va</option>
                    {GROOMING_UNITS.map((u) => (
                      <option key={u} value={u}>
                        {unitLabel(u, Number(every) || 2)}
                      </option>
                    ))}
                  </select>
                </div>
                {goes && size && (
                  <span className="hint">
                    Dura {durationFor(s, size)} min ({SIZE_LABEL[size].toLowerCase()}).
                  </span>
                )}
                <span className="error-msg">{message}</span>
              </fieldset>
            );
          })}
          <div className="field-row">
            <div className="field">
              <label htmlFor="pf-duration">
                Duración de {FULL_GROOM_LABEL.toLowerCase()} (min)
              </label>
              <input type="number" id="pf-duration" min={1} {...register("avgServiceDuration")} />
            </div>
            <div className={`field ${errors.lastVisitDate ? "has-error" : ""}`}>
              <label htmlFor="pf-last-visit">Última cita (opcional)</label>
              <FormDatePicker
                control={control}
                name="lastVisitDate"
                id="pf-last-visit"
                aria-describedby="pf-last-visit-hint"
                placeholder="Sin fecha"
                clearable
              />
              <span id="pf-last-visit-hint" className="hint">
                {pet?.lastAppointmentDate
                  ? `${lastAppointmentLabel(pet.lastAppointmentDate, todayIso)}. `
                  : ""}
                Puede ser pasada o futura: es la base para programar las siguientes.
              </span>
              <span className="error-msg">{errors.lastVisitDate?.message}</span>
            </div>
          </div>
          {incomplete && (
            <p>
              <IncompleteBadge />
            </p>
          )}
          <div className="modal-actions">
            <button type="button" className="btn btn-ghost" onClick={onClose}>
              Cancelar
            </button>
            <button
              type="submit"
              className={`btn btn-primary ${submitting ? "btn-loading" : ""}`}
              disabled={submitting}
            >
              {submitting ? <PawPrintsSpinner /> : "Guardar"}
            </button>
          </div>
        </form>
      </Modal>
      {error && <ErrorModal title="No se pudo guardar" message={error} onClose={clearError} />}
    </>
  );
}

function ownerLocationLabel(owner: Owner): string {
  if (owner.address) return owner.address;
  return owner.lat != null ? "punto marcado en el mapa" : "sin dirección";
}
