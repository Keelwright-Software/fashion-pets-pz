import type { SchedulingPetNote } from "@/modules/shared/lib/scheduling-api";

/** "Luna (Ana Mora)": con el dueño, porque hay mascotas con el mismo nombre. */
export function petLabel(n: SchedulingPetNote): string {
  return n.ownerName ? `${n.petName} (${n.ownerName})` : n.petName;
}
