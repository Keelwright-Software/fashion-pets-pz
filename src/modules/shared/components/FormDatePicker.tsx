"use client";

import { useController, type Control, type FieldValues, type Path } from "react-hook-form";

import { DatePicker, type DatePickerProps } from "./DatePicker";

// El DatePicker conectado a react-hook-form: el valor sigue siendo el string
// ISO que validan los esquemas zod, igual que con el <input type="date">.
export function FormDatePicker<T extends FieldValues>({
  control,
  name,
  ...props
}: Omit<DatePickerProps, "value" | "onChange" | "onBlur"> & {
  control: Control<T>;
  name: Path<T>;
}) {
  const { field } = useController({ control, name });
  return (
    <DatePicker
      {...props}
      value={(field.value as string | null | undefined) ?? ""}
      onChange={field.onChange}
      onBlur={field.onBlur}
    />
  );
}
