import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { DatePicker } from "./DatePicker";

afterEach(() => cleanup());

function setup(props: Partial<Parameters<typeof DatePicker>[0]> = {}) {
  const onChange = vi.fn();
  render(<DatePicker id="d" value="2027-01-15" onChange={onChange} {...props} />);
  return { onChange, field: screen.getByRole("button", { name: /15 ene 2027/i }) };
}

describe("DatePicker", () => {
  it("shows the picked date and opens on its month", () => {
    const { field } = setup();
    fireEvent.click(field);
    expect(screen.getByText("Enero 2027")).toBeTruthy();
    const selected = screen.getByRole("gridcell", { name: "Viernes 15 de Enero 2027" });
    expect(selected.getAttribute("aria-selected")).toBe("true");
  });

  it("picks a day with a click and closes", () => {
    const { field, onChange } = setup();
    fireEvent.click(field);
    fireEvent.click(screen.getByRole("gridcell", { name: "Viernes 22 de Enero 2027" }));
    expect(onChange).toHaveBeenCalledWith("2027-01-22");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("moves with the keyboard and picks with Enter", () => {
    const { field, onChange } = setup();
    fireEvent.click(field);
    const grid = screen.getByRole("grid");
    fireEvent.keyDown(grid, { key: "ArrowDown" }); // +7
    fireEvent.keyDown(grid, { key: "ArrowRight" }); // +1
    fireEvent.keyDown(grid, { key: "Enter" });
    expect(onChange).toHaveBeenCalledWith("2027-01-23");
  });

  it("does not pick days outside the range or disabled", () => {
    const { field, onChange } = setup({
      min: "2027-01-10",
      isDisabled: (iso) => iso === "2027-01-17",
    });
    fireEvent.click(field);
    fireEvent.click(screen.getByRole("gridcell", { name: "Martes 5 de Enero 2027" }));
    fireEvent.click(screen.getByRole("gridcell", { name: "Domingo 17 de Enero 2027" }));
    expect(onChange).not.toHaveBeenCalled();
  });

  it("navigates months and clears when allowed", () => {
    const { field, onChange } = setup({ clearable: true });
    fireEvent.click(field);
    fireEvent.click(screen.getByRole("button", { name: "Mes siguiente" }));
    expect(screen.getByText("Febrero 2027")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Borrar" }));
    expect(onChange).toHaveBeenCalledWith("");
  });

  it("closes with Escape without changing the value", () => {
    const { field, onChange } = setup();
    fireEvent.click(field);
    fireEvent.keyDown(screen.getByRole("grid"), { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(onChange).not.toHaveBeenCalled();
  });
});
