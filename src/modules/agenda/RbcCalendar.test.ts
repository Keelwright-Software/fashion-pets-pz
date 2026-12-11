import { describe, expect, it } from "vitest";
import { visibleHours, type RbcEvent } from "./RbcCalendar";

const event = (start: string, end: string) =>
  ({ start: new Date(`2027-06-02T${start}`), end: new Date(`2027-06-02T${end}`) }) as RbcEvent;
const hours = ([from, to]: [Date, Date]) => [from.getHours(), to.getHours()];

describe("visibleHours", () => {
  it("shows the shop's hours, from the full hour", () => {
    expect(hours(visibleHours([], "08:30", "16:00"))).toEqual([8, 16]);
  });

  it("never hides an appointment outside the shop's hours", () => {
    expect(
      hours(visibleHours([event("07:15", "08:00"), event("16:30", "17:10")], "08:00", "16:00")),
    ).toEqual([7, 18]);
  });

  it("without the shop's hours, the whole day", () => {
    const [from, to] = visibleHours([], undefined, undefined);
    expect([from.getHours(), to.getHours(), to.getMinutes()]).toEqual([0, 23, 59]);
  });
});
