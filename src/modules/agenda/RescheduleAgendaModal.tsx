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

import { petLabel } from "./lib/scheduling-notes";
import type { useRescheduleAgenda } from "./hooks/useRescheduleAgenda";

type RescheduleAgenda = ReturnType<typeof useRescheduleAgenda>;

function plural(n: number, one: string, many: string) {
  return `${n} ${n === 1 ? one : many}`;
}

function names(pets: PetRef[]) {
  return pets.map((p) => petLabel(p)).join(", ");
}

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

function KeptNote({ kept }: { kept: PetRef[] }) {
  if (kept.length === 0) return null;
  return (
    <p className="modal-body-text text-small">
      Con citas cargadas a mano, no se tocan ({kept.length}): {names(kept)}.
    </p>
  );
}

/**
 * Re-programar toda la agenda: vista previa → confirmar → reporte. Borra solo
 * las citas automáticas futuras que nadie editó y las vuelve a crear con el
 * motor; respeta las manuales y las editadas a mano.
 */
export function RescheduleAgendaModal({ r }: { r: RescheduleAgenda }) {
  if (r.report) {
    const rep = r.report;
    return (
      <Modal onClose={r.close} wide>
        <ModalHeader title={`Agenda ${rep.years.join(" y ")} re-programada`} onClose={r.close} />
        <p className="modal-body-text">
          Se borraron <strong>{plural(rep.deleted, "cita automática", "citas automáticas")}</strong>{" "}
          y se crearon <strong>{plural(rep.created, "cita", "citas")}</strong>.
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
  const nothingToDo = p != null && p.toDelete === 0 && p.toCreate === 0;
  return (
    <Modal onClose={r.close} wide blocking={r.running}>
      <ModalHeader
        title={p ? `Re-programar agenda ${p.years.join(" y ")}` : "Re-programar agenda"}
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
            Desde mañana, se borran las citas automáticas y el motor las vuelve a agendar con los
            datos actuales (frecuencias, días fijos, parejas, cupos y bloqueos). Las citas manuales,
            las completadas, las pasadas y las automáticas que se movieron o editaron a mano no se
            tocan.
          </p>
          <p className="modal-body-text">
            Se borran <strong>{plural(p.toDelete, "cita automática", "citas automáticas")}</strong>{" "}
            y se crean <strong>{plural(p.toCreate, "cita", "citas")}</strong> para{" "}
            {plural(p.pets, "mascota", "mascotas")}.
          </p>
          {p.edited > 0 ? (
            <p className="modal-body-text text-small">
              Se respetan{" "}
              {plural(p.edited, "cita automática editada", "citas automáticas editadas")} a mano.
            </p>
          ) : null}
          <KeptNote kept={p.kept} />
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
              {r.running ? <PawPrintsSpinner /> : "Re-programar"}
            </button>
          </div>
        </>
      ) : null}
    </Modal>
  );
}
