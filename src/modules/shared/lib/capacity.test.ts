import { describe, expect, it } from "vitest";

import { dailyCapacity } from "./capacity";

describe("dailyCapacity", () => {
  it("is the full-groom cap plus every active service's cap", () => {
    // El ejemplo del usuario: 7 de Grooming completo + 1 de Servicio rápido = 8.
    expect(dailyCapacity({ maxFullGroomPerDay: 7 }, [{ maxPetsPerDay: 1, active: true }])).toBe(8);
    expect(
      dailyCapacity({ maxFullGroomPerDay: 4 }, [
        { maxPetsPerDay: 3, active: true },
        { maxPetsPerDay: 10, active: true },
        { maxPetsPerDay: 2, active: true },
      ]),
    ).toBe(19);
  });

  it("leaves out inactive services", () => {
    expect(
      dailyCapacity({ maxFullGroomPerDay: 7 }, [
        { maxPetsPerDay: 1, active: true },
        { maxPetsPerDay: 5, active: false },
      ]),
    ).toBe(8);
  });

  it("is just the full-groom cap with no catalog services", () => {
    expect(dailyCapacity({ maxFullGroomPerDay: 6 }, [])).toBe(6);
  });
});
