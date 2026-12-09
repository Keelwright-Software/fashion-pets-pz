import { describe, expect, it } from "vitest";

import {
  applyResults,
  fixedDayWarning,
  matchesSearch,
  monthLabel,
  shiftMonth,
  toBatchItems,
  type DraftEntry,
} from "./month-booking";

const entry = (key: string, date: string, serviceId = ""): DraftEntry => ({
  key,
  petId: "rex",
  date,
  serviceId,
});

describe("month helpers", () => {
  it("formats and shifts months across years", () => {
    expect(monthLabel("2027-01")).toBe("Enero 2027");
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
    expect(shiftMonth("2027-01", -1)).toBe("2026-12");
  });
});

describe("fixedDayWarning", () => {
  it("warns only when the date is not the owner's fixed day", () => {
    expect(fixedDayWarning("2027-01-09", "saturday")).toBeNull(); // sábado
    expect(fixedDayWarning("2027-01-11", "saturday")).toBe("No es su día fijo (sábado).");
    expect(fixedDayWarning("2027-01-11", null)).toBeNull();
    expect(fixedDayWarning("", "saturday")).toBeNull();
  });
});

describe("toBatchItems", () => {
  it("sends only dated entries, with empty service as full groom", () => {
    expect(
      toBatchItems([entry("a", "2027-01-09"), entry("b", ""), entry("c", "2027-01-16", "s1")]),
    ).toEqual([
      { petId: "rex", date: "2027-01-09", serviceId: null },
      { petId: "rex", date: "2027-01-16", serviceId: "s1" },
    ]);
  });
});

describe("applyResults", () => {
  it("drops booked entries and keeps failed ones with their reason", () => {
    const entries = [entry("a", "2027-01-09"), entry("b", ""), entry("c", "2027-01-16")];
    const next = applyResults(entries, [
      {
        petId: "rex",
        date: "2027-01-09",
        serviceId: null,
        status: "created",
        appointmentId: "x",
        startTime: "08:00",
      },
      {
        petId: "rex",
        date: "2027-01-16",
        serviceId: null,
        status: "failed",
        reason: "Cupo lleno.",
      },
    ]);
    expect(next).toEqual([entry("b", ""), { ...entry("c", "2027-01-16"), error: "Cupo lleno." }]);
  });
});

describe("matchesSearch", () => {
  const pet = { petName: "Canela", ownerName: "Martín Mora" };
  it("matches the pet or the owner, ignoring accents and case", () => {
    expect(matchesSearch(pet, "CANE")).toBe(true);
    expect(matchesSearch(pet, "martin")).toBe(true);
    expect(matchesSearch(pet, "  ")).toBe(true);
    expect(matchesSearch(pet, "rex")).toBe(false);
  });
});
