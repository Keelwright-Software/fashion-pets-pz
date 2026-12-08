import type { Service, ShopConfig } from "../types";

// Capacidad del día (pedido del usuario, 2026-12-08): cada servicio tiene su
// cupo diario y el total que se puede recibir en un día es la suma de esos
// cupos — Grooming completo más cada servicio activo del catálogo. No hay un
// cupo general aparte. El backend valida cada cita contra el cupo de su
// servicio; este total es lo que se le muestra al Admin.
export function dailyCapacity(
  config: Pick<ShopConfig, "maxFullGroomPerDay">,
  services: readonly Pick<Service, "maxPetsPerDay" | "active">[],
): number {
  return services
    .filter((s) => s.active)
    .reduce((total, s) => total + s.maxPetsPerDay, config.maxFullGroomPerDay);
}
