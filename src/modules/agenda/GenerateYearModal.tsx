"use client";

import { Modal, ModalHeader } from "@/modules/shared/components/Modal";
import { PawPrintsSpinner } from "@/modules/shared/components/PawPrintsSpinner";
import { WalkingDogLoader } from "@/modules/shared/components/WalkingDogLoader";
import { formatDateLong } from "@/modules/shared/lib/date-utils";
import type {
  SchedulingPetNote,
  SchedulingServiceCount,
  SchedulingUnplacedNote,
} from "@/modules/shared/lib/scheduling-api";

import type { useGenerateYear } from "./hooks/useGenerateYear";
import { petLabel } from "./lib/scheduling-notes";

type GenerateYear = ReturnType<typeof useGenerateYear>;

function plural(n: number, one: string, many: string) {
  return `${n} ${n === 1 ? one : many}`;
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

// Un ciclo sin ningún día posible hasta fin de año (p. ej. un día fijo en que
// la tienda cierra) se informa y la mascota se anota en la lista de espera.
function UnplacedList({ year, notes }: { year: number; notes: SchedulingUnplacedNote[] }) {
  if (notes.length === 0) return null;
  return (
    <>
      <p className="modal-body-text">
        <strong>Sin lugar en {year}</strong>, van a la lista de espera (revisá su día fijo o los
        bloqueos):
      </p>
      <ul className="modal-body-text">
        {notes.map((n) => (
          <li key={n.petId}>
            {petLabel(n)}: desde el {formatDateLong(n.dueDate)}. {n.reason}
          </li>
        ))}
      </ul>
    </>
  );
}

// Cuántas de cada servicio: Grooming completo y los del catálogo van aparte.
function ByService({ counts }: { counts: SchedulingServiceCount[] | undefined }) {
  if (!counts || counts.length === 0) return null;
  return (
    <ul className="modal-body-text">
      {counts.map((c) => (
        <li key={c.serviceId ?? "full"}>
          {c.name}: {plural(c.count, "cita", "citas")}
        </li>
      ))}
    </ul>
  );
}

// Días abiertos que quedarían con menos de 2 citas: no debería pasar, pero
// si pasa se avisa antes de confirmar.
function SparseDays({ days }: { days: { date: string; count: number }[] | undefined }) {
  if (!days || days.length === 0) return null;
  return (
    <>
      <p className="modal-body-text">
        <strong>Días con menos de 2 citas</strong> (ninguna mascota puede ir sin romper una regla):
      </p>
      <ul className="modal-body-text">
        {days.map((d) => (
          <li key={d.date}>
            {formatDateLong(d.date)}: {d.count === 0 ? "sin citas" : "1 cita"}
          </li>
        ))}
      </ul>
    </>
  );
}

// HU-3.1 — vista previa → confirmar → reporte.
export function GenerateYearModal({ g }: { g: GenerateYear }) {
  if (g.report) {
    const r = g.report;
    return (
      <Modal onClose={g.close} wide>
        <ModalHeader title={`Agenda ${r.targetYear} programada`} onClose={g.close} />
        <p className="modal-body-text">
          Se crearon <strong>{plural(r.created, "cita", "citas")}</strong> para{" "}
          {plural(r.pets.length, "mascota", "mascotas")} entre el 01/01/{r.targetYear} y el 31/12/
          {r.targetYear}.
        </p>
        <ByService counts={r.byService} />
        <NoteList
          title="Necesitan revisión manual (las demás mascotas no se afectaron)"
          notes={r.failed}
        />
        <UnplacedList year={r.targetYear} notes={r.unplaced} />
        <NoteList title="Anotadas en la lista de espera" notes={r.waitlisted ?? []} />
        <NoteList title="Salteadas" notes={r.skipped} />
        {g.refreshFailed ? (
          <p className="modal-body-text text-small">
            La agenda puede no reflejar las citas nuevas todavía; recargá la página.
          </p>
        ) : null}
        <div className="modal-actions">
          <button className="btn btn-primary" onClick={g.close}>
            Listo
          </button>
        </div>
      </Modal>
    );
  }

  const p = g.preview;
  return (
    <Modal onClose={g.close} wide blocking={g.running}>
      <ModalHeader
        title={p ? `Programar agenda ${p.targetYear}` : "Programar agenda"}
        onClose={g.running ? undefined : g.close}
      />
      {g.previewLoading && !p ? (
        <WalkingDogLoader />
      ) : g.previewError ? (
        <>
          <p className="modal-body-text">No se pudo calcular la vista previa. {g.previewError}</p>
          <div className="modal-actions">
            <button className="btn btn-ghost" onClick={g.close}>
              Cerrar
            </button>
            <button className="btn btn-primary" onClick={g.retryPreview}>
              Reintentar
            </button>
          </div>
        </>
      ) : p ? (
        <>
          {p.lastScheduledAt ? (
            <p className="modal-body-text text-small">
              La agenda {p.targetYear} ya se programó el{" "}
              {formatDateLong(p.lastScheduledAt.slice(0, 10))}. Volver a programarla solo agrega lo
              que falte (por ejemplo, mascotas nuevas).
            </p>
          ) : null}
          <p className="modal-body-text">
            {p.appointmentsToCreate === 0 ? (
              <>No hay citas nuevas para crear.</>
            ) : (
              <>
                Se van a crear <strong>{plural(p.appointmentsToCreate, "cita", "citas")}</strong>{" "}
                para {plural(p.pets.length, "mascota", "mascotas")} entre el 01/01/{p.targetYear} y
                el 31/12/{p.targetYear}, a la hora de apertura.
              </>
            )}
          </p>
          <ByService counts={p.byService} />
          <UnplacedList year={p.targetYear} notes={p.unplaced} />
          <SparseDays days={p.sparseDays} />
          <NoteList title="Se van a saltear" notes={p.skipped} />
          {g.runError ? <p className="error-msg">{g.runError}</p> : null}
          <div className="modal-actions">
            <button className="btn btn-ghost" onClick={g.close} disabled={g.running}>
              Cancelar
            </button>
            <button
              className={`btn btn-primary ${g.running ? "btn-loading" : ""}`}
              onClick={g.confirm}
              disabled={g.running || p.appointmentsToCreate === 0}
            >
              {g.running ? <PawPrintsSpinner /> : "Confirmar"}
            </button>
          </div>
        </>
      ) : null}
    </Modal>
  );
}
