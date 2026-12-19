"use client";

import { ErrorModal } from "@/modules/shared/components/ErrorModal";
import { FormDatePicker } from "@/modules/shared/components/FormDatePicker";
import { Modal, ModalHeader } from "@/modules/shared/components/Modal";
import { PawPrintsSpinner } from "@/modules/shared/components/PawPrintsSpinner";
import { useServices } from "@/modules/shared/hooks/useServices";
import { dailyCapacity } from "@/modules/shared/lib/capacity";
import { formatDateLong, formatDateShort } from "@/modules/shared/lib/date-utils";
import { DAY_LABEL, DAY_OPTIONS } from "@/modules/shared/lib/labels";
import type { DayCapacityOverride, ShopConfig } from "@/modules/shared/types";

import { isOverCap, useDayCapacityOverrides } from "./hooks/useDayCapacityOverrides";
import { useWeekdayCapsForm } from "./hooks/useWeekdayCapsForm";
import { ShopConfigSaveModals } from "./ShopConfigSaveModals";

const pets = (n: number) => `${n} ${n === 1 ? "mascota" : "mascotas"}`;

// Cupo del día (2026-12-18): cuántas mascotas en total (todos los servicios
// juntos) se atienden un día de la semana o una fecha puntual. Sin cupo
// propio, el total del día es la suma de los cupos por servicio. Precedencia:
// fecha > día de la semana > suma.
export function DayCapacitySection({ config }: { config: ShopConfig }) {
  const { activeServices } = useServices();
  const total = dailyCapacity(config, activeServices);

  return (
    <div className="config-section card">
      <h2 className="text-h2">Cupo del día</h2>
      <span className="text-small">
        Cuántas mascotas en total se atienden ese día, sumando todos los servicios. Un día sin cupo
        propio recibe la suma de los cupos de cada servicio ({pets(total)}). Una fecha especial gana
        sobre el día de la semana. Cambiar un cupo no mueve citas ya agendadas.
      </span>
      <WeekdayCapsForm config={config} total={total} />
      <DateCaps />
    </div>
  );
}

function WeekdayCapsForm({ config, total }: { config: ShopConfig; total: number }) {
  const { register, errors, watch, handleSubmit, save } = useWeekdayCapsForm(config);
  const values = watch("days");
  const openDays = DAY_OPTIONS.filter((d) => config.openWeekdays.includes(d));

  return (
    <form onSubmit={handleSubmit} noValidate>
      <h3 className="text-h3">Por día de la semana</h3>
      <div className="field-row">
        {openDays.map((d) => {
          const error = errors.days?.[d]?.message;
          const n = Number(values?.[d]);
          const aboveSum = !error && Number.isInteger(n) && n > total;
          return (
            <div className={`field ${error ? "has-error" : ""}`} key={d}>
              <label htmlFor={`day-cap-${d}`}>{DAY_LABEL[d]}</label>
              <input
                id={`day-cap-${d}`}
                inputMode="numeric"
                placeholder={`${total} (suma)`}
                {...register(`days.${d}`)}
              />
              {aboveSum ? (
                <span className="hint-warning">
                  Los servicios suman {total}: no entra nadie más que eso.
                </span>
              ) : (
                <span className="error-msg">{error}</span>
              )}
            </div>
          );
        })}
      </div>
      <div className="form-footer">
        <p className="form-footer-note">Vacío = sin cupo propio.</p>
        <div className="form-actions">
          {save.saved && !save.busy && <span className="hint">Cambios guardados</span>}
          <button
            type="submit"
            className={`btn btn-primary ${save.busy ? "btn-loading" : ""}`}
            disabled={save.busy}
          >
            {save.busy ? <PawPrintsSpinner /> : "Guardar"}
          </button>
        </div>
      </div>
      <ShopConfigSaveModals save={save} />
    </form>
  );
}

function overrideLabel(o: DayCapacityOverride) {
  return `${o.label || "Fecha especial"} — ${formatDateShort(o.date)}: ${pets(o.maxPets)}`;
}

function DateCaps() {
  const c = useDayCapacityOverrides();

  return (
    <>
      <h3 className="text-h3">Fechas especiales</h3>
      <div className="blackout-list">
        {c.loading ? (
          <span className="text-small">Cargando…</span>
        ) : c.loadError ? (
          <span className="text-small">
            No se pudieron cargar las fechas.{" "}
            <button className="btn btn-text btn-sm" onClick={c.reload}>
              Reintentar
            </button>
          </span>
        ) : c.overrides.length === 0 ? (
          <span className="text-small">Sin fechas especiales.</span>
        ) : (
          c.overrides.map((o) => (
            <div className="blackout-item" key={o.id}>
              <span>
                {overrideLabel(o)}
                {c.editing?.id === o.id && <strong> (editando)</strong>}
                {isOverCap(o) && (
                  <>
                    {" "}
                    <span
                      className="badge badge-exception"
                      title="Las citas ya agendadas no se mueven solas: reprogramá esas citas a mano si hace falta."
                    >
                      Ya tiene {o.scheduledCount} citas
                    </span>
                  </>
                )}
              </span>
              <span>
                <button className="btn btn-text btn-sm" onClick={() => c.startEdit(o)}>
                  Editar
                </button>
                <button className="btn btn-text btn-sm" onClick={() => c.requestDelete(o)}>
                  Eliminar
                </button>
              </span>
            </div>
          ))
        )}
      </div>
      <form className="field-row" onSubmit={c.handleSubmit} noValidate>
        <div className={`field ${c.errors.date ? "has-error" : ""}`}>
          <label htmlFor="dc-date">Fecha</label>
          {c.editing ? (
            <input id="dc-date" value={formatDateShort(c.editing.date)} disabled readOnly />
          ) : (
            <FormDatePicker control={c.control} name="date" id="dc-date" />
          )}
          <span className="error-msg">{c.errors.date?.message}</span>
        </div>
        <div className={`field ${c.errors.maxPets ? "has-error" : ""}`}>
          <label htmlFor="dc-max">Mascotas ese día</label>
          <input id="dc-max" inputMode="numeric" {...c.register("maxPets")} />
          <span className="error-msg">{c.errors.maxPets?.message}</span>
        </div>
        <div className={`field ${c.errors.label ? "has-error" : ""}`}>
          <label htmlFor="dc-label">Etiqueta (opcional)</label>
          <input id="dc-label" placeholder="Ej: Nochebuena" {...c.register("label")} />
          <span className="error-msg">{c.errors.label?.message}</span>
        </div>
        <div className="form-actions">
          {c.editing && (
            <button type="button" className="btn btn-ghost" onClick={c.cancelEdit}>
              Cancelar
            </button>
          )}
          <button
            type="submit"
            className={`btn btn-primary ${c.busy ? "btn-loading" : ""}`}
            disabled={c.busy}
          >
            {c.busy ? <PawPrintsSpinner /> : c.editing ? "Guardar" : "Agregar"}
          </button>
        </div>
      </form>

      {c.toDelete && (
        <Modal onClose={c.closeDelete} blocking>
          <ModalHeader title="Quitar fecha especial" />
          <p className="modal-body-text">
            ¿Quitar el cupo especial del {formatDateLong(c.toDelete.date)}? Ese día vuelve al cupo
            de su día de la semana.
          </p>
          <div className="modal-actions">
            <button className="btn btn-ghost" onClick={c.closeDelete} disabled={c.deleting}>
              Cancelar
            </button>
            <button
              className={`btn btn-destructive ${c.deleting ? "btn-loading" : ""}`}
              onClick={c.confirmDelete}
              disabled={c.deleting}
            >
              {c.deleting ? <PawPrintsSpinner /> : "Quitar"}
            </button>
          </div>
        </Modal>
      )}
      {c.overCap && (
        <Modal onClose={c.closeOverCap}>
          <ModalHeader title="Ese día ya tiene más citas" onClose={c.closeOverCap} />
          <p className="modal-body-text">
            El cupo del {formatDateLong(c.overCap.date)} quedó en {pets(c.overCap.maxPets)}, pero ya
            hay {c.overCap.scheduledCount} citas agendadas. Ninguna se mueve ni se cancela: si hace
            falta, reprogramá esas citas a mano desde la Agenda. No se van a agendar citas nuevas
            ese día sin confirmarlo.
          </p>
          <div className="modal-actions">
            <button className="btn btn-primary" onClick={c.closeOverCap}>
              Entendido
            </button>
          </div>
        </Modal>
      )}
      {c.error && (
        <ErrorModal title="No se pudo guardar" message={c.error} onClose={c.clearError} />
      )}
    </>
  );
}
