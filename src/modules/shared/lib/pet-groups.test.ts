import { describe, expect, it } from "vitest";

import {
  PartialMoveError,
  companionAppointments,
  groupsByPetId,
  joinNames,
  mixedFrequencyWarning,
  partialMoveMessage,
  shiftedStart,
} from "./pet-groups";
import type { PetGroup, PetGroupMember } from "./pet-groups-api";
import type { Appointment } from "../types";

const member = (petId: string, over: Partial<PetGroupMember> = {}): PetGroupMember => ({
  petId,
  name: petId[0]!.toUpperCase() + petId.slice(1),
  size: "small",
  ownerId: `o-${petId}`,
  ownerName: `Dueño ${petId}`,
  groomingEvery: 1,
  groomingUnit: "month",
  avgServiceDurationMinutes: 60,
  ...over,
});
const PAIR: PetGroup = { id: "g1", members: [member("wicca"), member("choco")] };

const appt = (id: string, petId: string, over: Partial<Appointment> = {}): Appointment => ({
  id,
  petId,
  date: "2027-01-04",
  startTime: "09:00",
  durationMinutes: 60,
  serviceType: "full_groom",
  serviceId: null,
  source: "auto_scheduled",
  status: "scheduled",
  flaggedReason: null,
  ...over,
});

describe("companionAppointments", () => {
  const byPet = groupsByPetId([PAIR]);
  it("returns the active same-day appointments of the other group members", () => {
    const mine = appt("a1", "wicca");
    const all = [
      mine,
      appt("a2", "choco", { startTime: "10:00" }),
      appt("a3", "choco", { date: "2027-02-04" }),
      appt("a4", "rex"),
    ];
    expect(companionAppointments(mine, byPet, all).map((a) => a.id)).toEqual(["a2"]);
  });

  it("ignores cancelled ones and pets without a group", () => {
    expect(
      companionAppointments(appt("a1", "wicca"), byPet, [
        appt("a2", "choco", { status: "cancelled" }),
      ]),
    ).toEqual([]);
    expect(companionAppointments(appt("a4", "rex"), byPet, [appt("a1", "wicca")])).toEqual([]);
  });
});

describe("shiftedStart", () => {
  it("keeps the same distance to the moved appointment", () => {
    expect(shiftedStart("10:00", "09:00", "13:30")).toBe("14:30");
    expect(shiftedStart("09:00", "10:00", "11:00")).toBe("10:00");
  });
});

describe("joinNames", () => {
  it("joins with commas and a final y", () => {
    expect(joinNames(["Choco"])).toBe("Choco");
    expect(joinNames(["Choco", "Wicca"])).toBe("Choco y Wicca");
    expect(joinNames(["Choco", "Wicca", "Luna"])).toBe("Choco, Wicca y Luna");
  });
});

describe("mixedFrequencyWarning", () => {
  it("warns only when the members have different frequencies", () => {
    expect(mixedFrequencyWarning(PAIR)).toBeNull();
    expect(
      mixedFrequencyWarning({
        id: "g",
        members: [member("choco"), member("wicca", { groomingEvery: 2 })],
      }),
    ).toMatch(/más corta/);
  });
});

describe("partialMoveMessage", () => {
  it("says which appointment moved and which did not", () => {
    const err = new PartialMoveError(["Wicca"], "Choco", new Error("lleno"));
    expect(partialMoveMessage(err, (e) => (e as Error).message)).toBe(
      "Se movió la cita de Wicca, pero no la de Choco: lleno",
    );
  });
});
