"use client";

import { useQuery } from "@tanstack/react-query";

import { PawPrintsSpinner } from "@/modules/shared/components/PawPrintsSpinner";
import { WalkingDogLoader } from "@/modules/shared/components/WalkingDogLoader";
import { WarningIcon } from "@/modules/shared/components/WarningIcon";
import { useServices } from "@/modules/shared/hooks/useServices";
import { DAY_LABEL, DAY_OPTIONS } from "@/modules/shared/lib/labels";
import { shopConfigApi } from "@/modules/shared/lib/shop-config-api";
import type { Service, ShopConfig } from "@/modules/shared/types";

import { BlackoutsSection } from "./BlackoutsSection";
import { useCapacityForm } from "./hooks/useCapacityForm";
import { useHoursForm } from "./hooks/useHoursForm";
import { ServicesSection } from "./ServicesSection";
import { ShopConfigSaveModals } from "./ShopConfigSaveModals";

// "Configuración de Tienda" (Épica 4) contra la API real — capacidad
// (HU-4.2), horario (HU-4.3) y períodos de bloqueo (HU-4.1).
export function ConfigView() {
  const configQuery = useQuery({ queryKey: ["shop-config"], queryFn: shopConfigApi.get });

  return (
    <section className="screen" data-screen="config">
      <div className="screen-header">
        <h1 className="text-h1">Configuración de tienda</h1>
      </div>

      {configQuery.isPending ? (
        <WalkingDogLoader />
      ) : configQuery.isError ? (
        <div className="empty-state">
          <span className="empty-state-icon">
            <WarningIcon size={32} />
          </span>
          No se pudo cargar la configuración.
          <div style={{ marginTop: 8 }}>
            <button className="btn btn-secondary btn-sm" onClick={() => void configQuery.refetch()}>
              Reintentar
            </button>
          </div>
        </div>
      ) : (
        <>
          <CapacitySection config={configQuery.data} />
          <HoursSection config={configQuery.data} />
        </>
      )}

      <ServicesSection />
      <BlackoutsSection />
    </section>
  );
}

function SaveButton({ busy, saved }: { busy: boolean; saved: boolean }) {
  return (
    <div className="field" style={{ justifyContent: "flex-end" }}>
      <button
        type="submit"
        className={`btn btn-primary ${busy ? "btn-loading" : ""}`}
        disabled={busy}
      >
        {busy ? <PawPrintsSpinner /> : "Guardar"}
      </button>
      {saved && !busy && <span className="hint">Cambios guardados.</span>}
    </div>
  );
}

function CapacitySection({ config }: { config: ShopConfig }) {
  const { activeServices, loading, error, reload } = useServices();

  return (
    <div className="config-section card">
      <h2 className="text-h2">Capacidad</h2>
      <span className="text-small">
        Cuántas mascotas por día recibe cada servicio. El total del día es la suma.
      </span>
      {loading ? (
        <span className="text-small">Cargando…</span>
      ) : error ? (
        <span className="text-small">
          No se pudieron cargar los servicios.{" "}
          <button className="btn btn-text btn-sm" onClick={reload}>
            Reintentar
          </button>
        </span>
      ) : (
        <CapacityForm config={config} services={activeServices} />
      )}
    </div>
  );
}

function CapacityForm({ config, services }: { config: ShopConfig; services: Service[] }) {
  const { register, errors, handleSubmit, save, total } = useCapacityForm(config, services);

  return (
    <form onSubmit={handleSubmit} noValidate>
      <div className="field-row">
        <div className={`field ${errors.maxFullGroomPerDay ? "has-error" : ""}`}>
          <label htmlFor="cap-full-groom">Grooming completo</label>
          <input id="cap-full-groom" inputMode="numeric" {...register("maxFullGroomPerDay")} />
          <span className="error-msg">{errors.maxFullGroomPerDay?.message}</span>
        </div>
        {services.map((s) => (
          <div className={`field ${errors.services?.[s.id] ? "has-error" : ""}`} key={s.id}>
            <label htmlFor={`cap-${s.id}`}>{s.name}</label>
            <input id={`cap-${s.id}`} inputMode="numeric" {...register(`services.${s.id}`)} />
            <span className="error-msg">{errors.services?.[s.id]?.message}</span>
          </div>
        ))}
      </div>
      <div className="field-row" style={{ alignItems: "center" }}>
        <p aria-live="polite">
          Total por día: <strong>{total}</strong> {total === 1 ? "mascota" : "mascotas"}
        </p>
        <SaveButton busy={save.busy} saved={save.saved} />
      </div>
      <ShopConfigSaveModals save={save} />
    </form>
  );
}

function HoursSection({ config }: { config: ShopConfig }) {
  const { register, errors, handleSubmit, save } = useHoursForm(config);
  const hoursError = errors.openTime?.message ?? errors.closeTime?.message;

  return (
    <div className="config-section card">
      <h2 className="text-h2">Horario de atención</h2>
      <span className="text-small">
        Las citas solo pueden agendarse en estos días y dentro de este horario.
      </span>
      <form className="field-row" onSubmit={handleSubmit} noValidate>
        <div className={`field ${errors.openTime ? "has-error" : ""}`}>
          <label htmlFor="cf-open">Apertura</label>
          <input type="time" id="cf-open" {...register("openTime")} />
        </div>
        <div className={`field ${hoursError ? "has-error" : ""}`}>
          <label htmlFor="cf-close">Cierre</label>
          <input type="time" id="cf-close" {...register("closeTime")} />
          <span className="error-msg">{hoursError}</span>
        </div>
        <SaveButton busy={save.busy} saved={save.saved} />
        <fieldset
          className={`field ${errors.openWeekdays ? "has-error" : ""}`}
          style={{ border: 0, padding: 0, margin: 0, flexBasis: "100%" }}
        >
          <legend className="text-small" style={{ fontWeight: 600 }}>
            Días de atención
          </legend>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-3)" }}>
            {DAY_OPTIONS.map((d) => (
              <label className="checkbox-field" key={d} style={{ margin: 0 }}>
                <input type="checkbox" value={d} {...register("openWeekdays")} />
                {DAY_LABEL[d]}
              </label>
            ))}
          </div>
          <span className="error-msg">{errors.openWeekdays?.message}</span>
        </fieldset>
      </form>
      <ShopConfigSaveModals save={save} />
    </div>
  );
}
