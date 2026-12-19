"use client";

import { Modal, ModalHeader } from "@/modules/shared/components/Modal";
import { PawPrintsSpinner } from "@/modules/shared/components/PawPrintsSpinner";
import { WalkingDogLoader } from "@/modules/shared/components/WalkingDogLoader";
import { formatDateLong } from "@/modules/shared/lib/date-utils";
import type {
  PetRef,
  PetRescheduleUnplaced,
  SchedulingPetNote,
} from "@/modules/shared/lib/scheduling-api";
import { petLabel } from "@/modules/agenda/lib/scheduling-notes";

import { usePetReschedule } from "./hooks/usePetReschedule";

function plural(n: number, one: string, many: string) {
  return `${n} ${n === 1 ? one : many}`;
}

function names(pets: PetRef[]) {
  return pets.map((p) => p.petName).join(", ");
}

function yearsLabel(years: number[]) {
  return years.join(" y ");
}

// Un ciclo sin ningún día posible: por qué (cupo lleno, bloqueo, día fijo…).
function UnplacedList({ notes }: { notes: PetRescheduleUnplaced[] }) {
  if (notes.length === 0) return null;
  return (
    <>
      <p className="modal-body-text">
        <strong>Sin lugar</strong> (van a la lista de espera):
      </p>
      <ul className="modal-body-text">
        {notes.map((n) => (
          <li key={`${n.petId}-${n.service}`}>
            {petLabel(n)}, {n.service}: desde el {formatDateLong(n.dueDate)}. {n.reason}
            {n.detail ? ` ${n.detail}` : ""}
          </li>
        ))}
      </ul>
    </>
  );
}

function NoteList({ title, notes }: { title: string; notes: SchedulingPetNote[] }) {
  if (notes.length === 0) return null;
  return (
    <>
      <p className="modal-body-text">
        <strong>{title}</strong>
      </p>
      <ul className="modal-body-text">
        {notes.map((n) => (
          <li key={`${n.petId}-${n.reason}`}>
            {petLabel(n)}: {n.reason}
          </li>
        ))}
      </ul>
    </>
  );
}

/**
 * Vista previa → confirmar → reporte de re-programar una mascota (y las que
 * vienen con ella). Muestra qué citas se borran, cuáles se crean y las que no
 * tienen lugar, con el motivo.
 */
export function PetRescheduleModal({
  petId,
  petName,
  onClose,
}: {
  petId: string;
  petName: string;
  onClose: () => void;
}) {
  const r = usePetReschedule(petId, onClose);
  const showPet = (r.preview?.pets.length ?? 1) > 1;

  if (r.report) {
    const rep = r.report;
    return (
      <Modal onClose={r.close} wide>
        <ModalHeader title={`Citas de ${petName} re-programadas`} onClose={r.close} />
        <p className="modal-body-text">
          Se borraron <strong>{plural(rep.deleted, "cita", "citas")}</strong> y se crearon{" "}
          <strong>{plural(rep.created, "cita", "citas")}</strong>
          {rep.pets.length > 1 ? ` para ${names(rep.pets)}` : ""}.
        </p>
        <UnplacedList notes={rep.unplaced} />
        <NoteList title="Anotadas en la lista de espera" notes={rep.waitlisted} />
        <NoteList title="Necesitan revisión manual" notes={rep.failed} />
        <NoteList title="Salteadas" notes={rep.skipped} />
        {r.refreshFailed ? (
          <p className="modal-body-text text-small">
            La agenda puede no reflejar los cambios todavía; recargá la página.
          </p>
        ) : null}
        <div className="modal-actions">
          <button className="btn btn-primary" onClick={r.close}>
            Listo
          </button>
        </div>
      </Modal>
    );
  }

  const p = r.preview;
  const nothingToDo = p != null && p.toDelete.length === 0 && p.toCreate.length === 0;
  return (
    <Modal onClose={r.close} wide blocking={r.running}>
      <ModalHeader
        title={`Re-programar citas de ${petName}`}
        onClose={r.running ? undefined : r.close}
      />
      {r.previewLoading && !p ? (
        <WalkingDogLoader />
      ) : r.previewError ? (
        <>
          <p className="modal-body-text">{r.previewError}</p>
          <div className="modal-actions">
            <button className="btn btn-ghost" onClick={r.close}>
              Cerrar
            </button>
            <button className="btn btn-primary" onClick={r.retryPreview}>
              Reintentar
            </button>
          </div>
        </>
      ) : p ? (
        <>
          <p className="modal-body-text">
            Agenda {yearsLabel(p.years)}, desde mañana. Se borran sus citas automáticas futuras y se
            vuelven a agendar con la frecuencia nueva en los días más cercanos con lugar. Las
            completadas, las pasadas y las cargadas a mano no se tocan.
          </p>
          {showPet ? (
            <p className="modal-body-text">
              Vienen juntas, así que también se re-programan:{" "}
              <strong>{names(p.pets.filter((x) => x.petId !== petId))}</strong>.
            </p>
          ) : null}
          {p.kept.length > 0 ? (
            <p className="modal-body-text text-small">
              {names(p.kept)} tiene{p.kept.length === 1 ? "" : "n"} sus citas cargadas a mano: no se
              tocan.
            </p>
          ) : null}

          <p className="modal-body-text">
            <strong>Se borran {plural(p.toDelete.length, "cita", "citas")}</strong>
          </p>
          {p.toDelete.length > 0 ? (
            <ul className="modal-body-text">
              {p.toDelete.map((a) => (
                <li key={a.id}>
                  {formatDateLong(a.date)}
                  {showPet ? ` — ${a.petName}` : ""} — {a.service}
                </li>
              ))}
            </ul>
          ) : null}

          <p className="modal-body-text">
            <strong>Se crean {plural(p.toCreate.length, "cita", "citas")}</strong> (a la hora de
            apertura)
          </p>
          {p.toCreate.length > 0 ? (
            <ul className="modal-body-text">
              {p.toCreate.map((a) => (
                <li key={`${a.petId}-${a.date}-${a.service}`}>
                  {formatDateLong(a.date)}
                  {showPet ? ` — ${a.petName}` : ""} — {a.service}
                  {a.flaggedReason ? (
                    <span className="text-small">
                      {" "}
                      · {a.flaggedReason}
                      {a.shiftDetail ? ` ${a.shiftDetail}` : ""}
                    </span>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : null}

          <UnplacedList notes={p.unplaced} />
          <NoteList title="Se saltean" notes={p.skipped} />
          {r.runError ? <p className="error-msg">{r.runError}</p> : null}
          <div className="modal-actions">
            <button className="btn btn-ghost" onClick={r.close} disabled={r.running}>
              Cancelar
            </button>
            <button
              className={`btn btn-primary ${r.running ? "btn-loading" : ""}`}
              onClick={r.confirm}
              disabled={r.running || nothingToDo}
            >
              {r.running ? <PawPrintsSpinner /> : "Confirmar"}
            </button>
          </div>
        </>
      ) : null}
    </Modal>
  );
}
