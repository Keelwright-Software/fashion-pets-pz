import { describe, expect, it } from "vitest";

import { petLabel } from "./scheduling-notes";

describe("petLabel", () => {
  it("adds the owner so pets with the same name can be told apart", () => {
    const note = { petId: "l1", petName: "Luna", reason: "Sin historial" };
    expect(petLabel({ ...note, ownerName: "Ana Mora" })).toBe("Luna (Ana Mora)");
    expect(petLabel({ ...note, ownerName: "" })).toBe("Luna");
  });
});
