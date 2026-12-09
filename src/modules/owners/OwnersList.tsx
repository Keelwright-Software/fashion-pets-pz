"use client";

import { useState } from "react";
import Link from "next/link";

import { DAY_LABEL, DAY_OPTIONS, SIZE_LABEL } from "@/modules/shared/lib/labels";
import type { PetSize } from "@/modules/shared/types";
import { SearchIcon } from "@/modules/shared/components/SearchIcon";
import { WalkingDogLoader } from "@/modules/shared/components/WalkingDogLoader";
import { WarningIcon } from "@/modules/shared/components/WarningIcon";

import { OwnerForm } from "./OwnerForm";
import { useOwnersList } from "./hooks/useOwnersList";

// Puerto de la pantalla "Dueños — Lista" (renderOwnersList() en app.js).
export function OwnersList() {
  const {
    query,
    setQuery,
    filters,
    setFilter,
    activeFilters,
    clearFilters,
    owners,
    total,
    page,
    setPage,
    totalPages,
    loading,
    error,
  } = useOwnersList();
  const [creating, setCreating] = useState(false);

  return (
    <section className="screen" data-screen="owners">
      <div className="screen-header">
        <h1 className="text-h1">Dueños</h1>
        <button className="btn btn-primary" onClick={() => setCreating(true)}>
          + Nuevo dueño
        </button>
      </div>
      <div className="field field-search">
        <input
          type="search"
          placeholder="Buscar por dueño, mascota o teléfono…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>
      <div className="owner-filters" role="group" aria-label="Filtros de dueños">
        <label className="owner-filter">
          <span>Día fijo</span>
          <select value={filters.fixedDay} onChange={(e) => setFilter("fixedDay", e.target.value)}>
            <option value="">Todos</option>
            <option value="none">Sin día fijo</option>
            {DAY_OPTIONS.map((d) => (
              <option key={d} value={d}>
                {DAY_LABEL[d]}
              </option>
            ))}
          </select>
        </label>
        <label className="owner-filter">
          <span>Mascotas</span>
          <select
            value={filters.petCount}
            onChange={(e) => setFilter("petCount", e.target.value as "" | "one" | "many")}
          >
            <option value="">Todas</option>
            <option value="one">Una</option>
            <option value="many">Dos o más</option>
          </select>
        </label>
        <label className="owner-filter">
          <span>Tamaño</span>
          <select value={filters.petSize} onChange={(e) => setFilter("petSize", e.target.value)}>
            <option value="">Todos</option>
            {(Object.keys(SIZE_LABEL) as PetSize[]).map((s) => (
              <option key={s} value={s}>
                {SIZE_LABEL[s]}
              </option>
            ))}
          </select>
        </label>
        {(
          [
            ["needsPickup", "Pickup"],
            ["aggressive", "Agresivo"],
            ["noHistory", "Mascota sin citas"],
          ] as const
        ).map(([key, text]) => (
          <button
            key={key}
            type="button"
            className={`owner-filter-toggle ${filters[key] ? "is-active" : ""}`}
            aria-pressed={filters[key]}
            onClick={() => setFilter(key, !filters[key])}
          >
            {text}
          </button>
        ))}
        {activeFilters > 0 ? (
          <>
            <span className="owner-filters-count">
              {total} {total === 1 ? "dueño" : "dueños"}
            </span>
            <button type="button" className="btn btn-ghost btn-sm" onClick={clearFilters}>
              Limpiar filtros
            </button>
          </>
        ) : null}
      </div>
      {error && (
        <div className="empty-state">
          <span className="empty-state-icon">
            <WarningIcon size={32} />
          </span>
          {error}
        </div>
      )}
      {!error && loading && owners.length === 0 ? (
        <WalkingDogLoader />
      ) : (
        <>
          <div className="data-table">
            {owners.length === 0 ? (
              <div className="empty-state">
                <span className="empty-state-icon">
                  <SearchIcon size={32} />
                </span>
                No se encontraron dueños.
              </div>
            ) : (
              owners.map((o) => (
                <Link href={`/owners/${o.id}`} className="data-row" key={o.id}>
                  <div className="data-row-main">
                    <strong>{o.name}</strong>
                    <span className="text-small">{o.phone}</span>
                  </div>
                  <div className="data-row-meta">
                    {o.fixedVisitDay ? (
                      <span className="badge badge-size">
                        Día fijo: {DAY_LABEL[o.fixedVisitDay]}
                      </span>
                    ) : null}
                    <span className="text-small">
                      {o.petCount} mascota{o.petCount === 1 ? "" : "s"}
                    </span>
                  </div>
                </Link>
              ))
            )}
          </div>
          {totalPages > 1 && (
            <div className="modal-actions modal-actions-center">
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                disabled={page <= 1}
                onClick={() => setPage(page - 1)}
              >
                ← Anterior
              </button>
              <span className="text-small">
                Página {page} de {totalPages}
              </span>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                disabled={page >= totalPages}
                onClick={() => setPage(page + 1)}
              >
                Siguiente →
              </button>
            </div>
          )}
        </>
      )}
      {creating && <OwnerForm existingOwners={owners} onClose={() => setCreating(false)} />}
    </section>
  );
}
