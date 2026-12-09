import { describe, expect, it } from "vitest";

import type { Appointment, BlackoutPeriod, Weekday } from "@/modules/shared/types";

import { countLabel, dayLabel, listDays, listYear } from "./agenda-list";

const MON_TO_SAT: Weekday[] = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

const appt = (id: string, date: string, startTime: string, status = "scheduled"): Appointment =>
  ({
    id,
    petId: `pet-${id}`,
    date,
    startTime,
    durationMinutes: 60,
    serviceType: "full_groom",
    serviceId: null,
    status,
    source: "manual",
    flaggedReason: null,
  }) as Appointment;

describe("listDays", () => {
  // Semana del lunes 7 al domingo 13 de diciembre de 2026.
  const week = (appointments: Appointment[], blackouts: BlackoutPeriod[] = []) =>
    listDays("2026-12-07", "2026-12-13", appointments, blackouts, MON_TO_SAT);

  it("lists every open day, including the ones without appointments", () => {
    const days = week([appt("a", "2026-12-08", "10:00")]);
    expect(days.map((d) => d.iso)).toEqual([
      "2026-12-07",
      "2026-12-08",
      "2026-12-09",
      "2026-12-10",
      "2026-12-11",
      "2026-12-12",
    ]);
    expect(days.map((d) => d.active)).toEqual([0, 1, 0, 0, 0, 0]);
  });

  it("shows a closed day only when it has appointments", () => {
    const days = week([appt("a", "2026-12-13", "10:00")]);
    expect(days.at(-1)).toMatchObject({ iso: "2026-12-13", closed: true, active: 1 });
  });

  it("sorts by time and leaves cancelled ones out of the count", () => {
    const [, tuesday] = week([
      appt("late", "2026-12-08", "14:00"),
      appt("gone", "2026-12-08", "09:00", "cancelled"),
      appt("early", "2026-12-08", "09:00"),
    ]);
    expect(tuesday?.appointments.map((a) => a.id)).toEqual(["early", "gone", "late"]);
    expect(tuesday?.active).toBe(2);
  });

  it("marks blocked days with the name of the block", () => {
    const days = week(
      [],
      [{ id: "b", startDate: "2026-12-10", endDate: "2026-12-11", label: "Vacaciones" }],
    );
    expect(days.map((d) => d.blackout)).toEqual([
      null,
      null,
      null,
      "Vacaciones",
      "Vacaciones",
      null,
    ]);
  });

  it("ignores appointments outside the range", () => {
    expect(week([appt("a", "2026-12-14", "10:00")]).every((d) => d.active === 0)).toBe(true);
  });
});

describe("listYear", () => {
  it("returns the twelve months with their own days", () => {
    const months = listYear(
      2027,
      [appt("a", "2027-01-04", "10:00"), appt("b", "2027-12-31", "10:00")],
      [],
      MON_TO_SAT,
    );
    expect(months).toHaveLength(12);
    expect(months[0]?.days[0]?.iso).toBe("2027-01-01");
    expect(months[1]?.days.at(-1)?.iso).toBe("2027-02-27");
    expect(months[11]?.days.at(-1)?.iso).toBe("2027-12-31");
    expect(months.map((m) => m.active)).toEqual([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1]);
  });
});

describe("labels", () => {
  it("names the day and counts in Spanish", () => {
    expect(dayLabel("2026-12-08")).toBe("Martes 8 de diciembre");
    expect(countLabel(1)).toBe("1 cita");
    expect(countLabel(3)).toBe("3 citas");
  });
});
