"use client";

import { ErrorModal } from "@/modules/shared/components/ErrorModal";
import { Modal, ModalHeader } from "@/modules/shared/components/Modal";
import { PawPrintsSpinner } from "@/modules/shared/components/PawPrintsSpinner";
import { joinNames, mixedFrequencyWarning } from "@/modules/shared/lib/pet-groups";

import { MAX_GROUP_SIZE, usePetGroupsView } from "./hooks/usePetGroupsView";

// Pantalla "Parejas": mascotas que van juntas (p. ej. Choco y Wicca, de dueños
// distintos). "Programar agenda" las pone el mismo día, una detrás de la otra,
// y al mover o cancelar la cita de una la Agenda ofrece hacer lo mismo con la
// otra. Antes era una sección de Configuración; el usuario la quiso aparte.
export function PetGroupsView() {
  const s = usePetGroupsView();

  return (
    <section className="screen" data-screen="pet-groups">
      <div className="screen-header">
        <h1 className="text-h1">Mascotas que van juntas</h1>
        <button className="btn btn-primary" onClick={s.openNew}>
          + Agregar pareja o grupo
        </button>
      </div>
      <div className="config-section card">
        <span className="text-small">
          Mascotas que siempre vienen el mismo día, aunque sean de dueños distintos. La agenda
          automática las pone el mismo día y en horarios seguidos, en el orden indicado.
        </span>
        <div className="blackout-list">
          {s.loading ? (
            <span className="text-small">Cargando…</span>
          ) : s.loadError ? (
            <span className="text-small">
              No se pudieron cargar los grupos.{" "}
              <button className="btn btn-text btn-sm" onClick={s.reload}>
                Reintentar
              </button>
            </span>
          ) : s.groups.length === 0 ? (
            <span className="text-small">Todavía no hay mascotas que vayan juntas.</span>
          ) : (
            s.groups.map((g) => {
              const warning =
                g.members.length < 2
                  ? "Quedó una sola mascota en el grupo: la agenda la programa sola."
                  : mixedFrequencyWarning(g);
              return (
                <div className="blackout-item" key={g.id}>
                  <span>
                    <strong>{joinNames(g.members.map((m) => m.name))}</strong>
                    <br />
                    <span className="text-small">
                      {g.members.map((m) => `${m.name}: ${m.ownerName}`).join(" · ")}
                    </span>
                    {warning ? (
                      <>
                        <br />
                        <span className="text-small" style={{ color: "var(--color-accent-text)" }}>
                          {warning}
                        </span>
                      </>
                    ) : null}
                  </span>
                  <span>
                    <button className="btn btn-text btn-sm" onClick={() => s.openEdit(g)}>
                      Editar
                    </button>
                    <button className="btn btn-text btn-sm" onClick={() => s.askRemove(g)}>
                      Quitar
                    </button>
                  </span>
                </div>
              );
            })
          )}
        </div>
      </div>

      {s.editing ? (
        <Modal onClose={s.close}>
          <ModalHeader
            title={s.editing === "new" ? "Agregar pareja o grupo" : "Editar grupo"}
            onClose={s.close}
          />
          <span className="text-small">
            En el orden en que se atienden (de 2 a {MAX_GROUP_SIZE} mascotas).
          </span>
          <div className="blackout-list">
            {s.selected.length === 0 ? (
              <span className="text-small">Buscá las mascotas por nombre.</span>
            ) : (
              s.selected.map((p, i) => (
                <div className="blackout-item" key={p.petId}>
                  <span>
                    {i + 1}. <strong>{p.name}</strong>{" "}
                    <span className="text-small">{p.ownerName}</span>
                  </span>
                  <span>
                    <button
                      className="btn btn-text btn-sm"
                      aria-label={`Subir a ${p.name}`}
                      disabled={i === 0}
                      onClick={() => s.move(i, -1)}
                    >
                      ↑
                    </button>
                    <button
                      className="btn btn-text btn-sm"
                      aria-label={`Bajar a ${p.name}`}
                      disabled={i === s.selected.length - 1}
                      onClick={() => s.move(i, 1)}
                    >
                      ↓
                    </button>
                    <button
                      className="btn btn-text btn-sm"
                      onClick={() => s.removeSelected(p.petId)}
                    >
                      Sacar
                    </button>
                  </span>
                </div>
              ))
            )}
          </div>
          {s.full ? (
            <span className="text-small">Llegaste al máximo de {MAX_GROUP_SIZE} mascotas.</span>
          ) : (
            <div className="field">
              <label htmlFor="pg-search">Agregar mascota</label>
              <input
                id="pg-search"
                type="search"
                autoComplete="off"
                placeholder="Nombre de la mascota"
                value={s.search}
                onChange={(e) => s.setSearch(e.target.value)}
              />
              {s.search.trim().length >= 2 ? (
                <div className="blackout-list" aria-live="polite">
                  {s.searching && s.results.length === 0 ? (
                    <span className="text-small">Buscando…</span>
                  ) : s.searchError ? (
                    <span className="text-small">No se pudo buscar. Probá de nuevo.</span>
                  ) : s.results.length === 0 ? (
                    <span className="text-small">Sin resultados.</span>
                  ) : (
                    s.results.map((r) => (
                      <div className="blackout-item" key={r.petId}>
                        <span>
                          <strong>{r.name}</strong>{" "}
                          <span className="text-small">{r.ownerName}</span>
                          {r.takenBy ? (
                            <>
                              <br />
                              <span className="text-small">Ya va con {r.takenBy}</span>
                            </>
                          ) : null}
                        </span>
                        <button
                          className="btn btn-secondary btn-sm"
                          disabled={!!r.takenBy}
                          onClick={() => s.add(r)}
                        >
                          Agregar
                        </button>
                      </div>
                    ))
                  )}
                </div>
              ) : null}
            </div>
          )}
          <div className="modal-actions">
            <button type="button" className="btn btn-ghost" onClick={s.close}>
              Cancelar
            </button>
            <button
              type="button"
              className={`btn btn-primary ${s.saving ? "btn-loading" : ""}`}
              disabled={!s.canSave}
              onClick={s.save}
            >
              {s.saving ? <PawPrintsSpinner /> : "Guardar"}
            </button>
          </div>
        </Modal>
      ) : null}

      {s.removing ? (
        <Modal onClose={s.cancelRemove} blocking>
          <ModalHeader title="Quitar grupo" />
          <p className="modal-body-text">
            ¿Dejar de programar juntas a{" "}
            <strong>{joinNames(s.removing.members.map((m) => m.name))}</strong>? Las citas que ya
            tienen no cambian.
          </p>
          <div className="modal-actions">
            <button className="btn btn-ghost" onClick={s.cancelRemove} disabled={s.deleting}>
              Cancelar
            </button>
            <button className="btn btn-destructive" onClick={s.confirmRemove} disabled={s.deleting}>
              {s.deleting ? <PawPrintsSpinner /> : "Quitar"}
            </button>
          </div>
        </Modal>
      ) : null}

      {s.error ? (
        <ErrorModal title="No se pudo guardar" message={s.error} onClose={s.clearError} />
      ) : null}
    </section>
  );
}
