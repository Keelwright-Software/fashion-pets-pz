import { describe, expect, it } from "vitest";

import { inRange, monthGrid, monthTitle, pickerLabel, shiftMonthStart } from "./calendar-month";

describe("monthGrid", () => {
  it("lays out the month in Monday-first weeks with gaps", () => {
    const weeks = monthGrid("2027-01-01"); // el 1 cae viernes
    expect(weeks[0]).toEqual([null, null, null, null, "2027-01-01", "2027-01-02", "2027-01-03"]);
    expect(weeks.at(-1)).toEqual([
      "2027-01-25",
      "2027-01-26",
      "2027-01-27",
      "2027-01-28",
      "2027-01-29",
      "2027-01-30",
      "2027-01-31",
    ]);
  });

  it("pads the last week of a short month", () => {
    const weeks = monthGrid("2027-02-01"); // lunes 1, 28 días
    expect(weeks).toHaveLength(4);
    expect(weeks[0][0]).toBe("2027-02-01");
  });
});

describe("labels and ranges", () => {
  it("formats the title and the picked date in Spanish", () => {
    expect(monthTitle("2027-01-01")).toBe("Enero 2027");
    expect(pickerLabel("2027-01-29")).toBe("Vie 29 ene 2027");
  });

  it("checks optional bounds", () => {
    expect(inRange("2027-01-10", "2027-01-01", "2027-01-31")).toBe(true);
    expect(inRange("2026-12-31", "2027-01-01")).toBe(false);
    expect(inRange("2027-02-01", undefined, "2027-01-31")).toBe(false);
  });

  it("shifts months across years", () => {
    expect(shiftMonthStart("2027-01-01", -1)).toBe("2026-12-01");
    expect(shiftMonthStart("2026-12-01", 1)).toBe("2027-01-01");
  });
});
