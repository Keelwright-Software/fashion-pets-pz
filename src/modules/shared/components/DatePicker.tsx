"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";

import { addDays, formatDateLong, toISODate } from "../lib/date-utils";
import {
  inRange,
  monthGrid,
  monthStartOf,
  monthTitle,
  pickerLabel,
  shiftMonthStart,
} from "../lib/calendar-month";

const WEEKDAY_INITIALS = ["L", "M", "M", "J", "V", "S", "D"];
/** Alto aproximado del calendario abierto (seis semanas y el pie). */
const POPOVER_HEIGHT = 360;

export interface DatePickerProps {
  id: string;
  /** ISO (aaaa-mm-dd) o "" sin fecha. */
  value: string;
  onChange: (iso: string) => void;
  onBlur?: () => void;
  min?: string;
  max?: string;
  /** Días que no se pueden elegir además de min/max (p. ej. días cerrados). */
  isDisabled?: (iso: string) => boolean;
  placeholder?: string;
  /** Muestra "Borrar" para dejar el campo sin fecha. */
  clearable?: boolean;
  invalid?: boolean;
  "aria-describedby"?: string;
}

// Selector de fechas propio: un campo con el estilo de los inputs y un
// calendario que se abre debajo, con la semana de lunes a domingo como la
// agenda. Teclado: flechas mueven el día, Re Pág/Av Pág el mes, Inicio/Fin la
// semana, Enter elige y Escape cierra.
export function DatePicker({
  id,
  value,
  onChange,
  onBlur,
  min,
  max,
  isDisabled,
  placeholder = "Elegí una fecha",
  clearable = false,
  invalid = false,
  "aria-describedby": describedBy,
}: DatePickerProps) {
  const today = toISODate(new Date());
  const [open, setOpen] = useState(false);
  /** Se abre hacia arriba si abajo no entra el calendario. */
  const [above, setAbove] = useState(false);
  const [focused, setFocused] = useState(value || today);
  const [month, setMonth] = useState(monthStartOf(value || (min && min > today ? min : today)));
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const dialogId = useId();

  const selectable = (iso: string) => inRange(iso, min, max) && !isDisabled?.(iso);

  function openAt(iso: string) {
    const rect = triggerRef.current?.getBoundingClientRect();
    if (rect) {
      const below = window.innerHeight - rect.bottom;
      setAbove(below < POPOVER_HEIGHT && rect.top > below);
    }
    setFocused(iso);
    setMonth(monthStartOf(iso));
    setOpen(true);
  }

  function close(returnFocus: boolean) {
    setOpen(false);
    onBlur?.();
    if (returnFocus) triggerRef.current?.focus();
  }

  function pick(iso: string) {
    if (!selectable(iso)) return;
    onChange(iso);
    close(true);
  }

  function moveFocus(iso: string) {
    setFocused(iso);
    setMonth(monthStartOf(iso));
  }

  // Al abrir o mover, el foco va al día enfocado.
  useEffect(() => {
    if (!open) return;
    gridRef.current?.querySelector<HTMLButtonElement>(`[data-iso="${focused}"]`)?.focus();
  }, [open, focused, month]);

  // Un clic fuera cierra sin cambiar nada.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) close(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- close es estable en la práctica
  }, [open]);

  function onGridKey(e: KeyboardEvent) {
    const moves: Record<string, () => string> = {
      ArrowLeft: () => addDays(focused, -1),
      ArrowRight: () => addDays(focused, 1),
      ArrowUp: () => addDays(focused, -7),
      ArrowDown: () => addDays(focused, 7),
      PageUp: () => shiftDay(focused, -1),
      PageDown: () => shiftDay(focused, 1),
      Home: () => addDays(focused, -weekIndex(focused)),
      End: () => addDays(focused, 6 - weekIndex(focused)),
    };
    if (moves[e.key]) {
      e.preventDefault();
      moveFocus(moves[e.key]());
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      pick(focused);
    } else if (e.key === "Escape") {
      e.preventDefault();
      close(true);
    }
  }

  return (
    <div className="date-picker" ref={rootRef}>
      <button
        type="button"
        id={id}
        ref={triggerRef}
        className={`date-picker-field ${invalid ? "is-invalid" : ""} ${value ? "" : "is-empty"}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? dialogId : undefined}
        aria-describedby={describedBy}
        onClick={() => (open ? close(false) : openAt(value || (min && min > today ? min : today)))}
      >
        <span className="date-picker-value">{value ? pickerLabel(value) : placeholder}</span>
        <CalendarGlyph />
      </button>

      {open ? (
        <div
          className={`date-picker-popover ${above ? "is-above" : ""}`}
          id={dialogId}
          role="dialog"
          aria-modal="false"
          aria-label="Elegir fecha"
        >
          <div className="date-picker-head">
            <button
              type="button"
              className="date-picker-nav"
              aria-label="Mes anterior"
              onClick={() => setMonth((m) => shiftMonthStart(m, -1))}
            >
              ‹
            </button>
            <span className="date-picker-title" aria-live="polite">
              {monthTitle(month)}
            </span>
            <button
              type="button"
              className="date-picker-nav"
              aria-label="Mes siguiente"
              onClick={() => setMonth((m) => shiftMonthStart(m, 1))}
            >
              ›
            </button>
          </div>

          <div className="date-picker-grid" role="grid" ref={gridRef} onKeyDown={onGridKey}>
            <div className="date-picker-row" role="row">
              {WEEKDAY_INITIALS.map((d, i) => (
                <span key={i} className="date-picker-weekday" role="columnheader">
                  {d}
                </span>
              ))}
            </div>
            {monthGrid(month).map((week, w) => (
              <div className="date-picker-row" role="row" key={w}>
                {week.map((iso, i) =>
                  iso ? (
                    <button
                      type="button"
                      role="gridcell"
                      key={iso}
                      data-iso={iso}
                      className={[
                        "date-picker-day",
                        iso === value ? "is-selected" : "",
                        iso === today ? "is-today" : "",
                      ].join(" ")}
                      aria-selected={iso === value}
                      aria-label={formatDateLong(iso)}
                      aria-disabled={!selectable(iso)}
                      tabIndex={iso === focused ? 0 : -1}
                      onClick={() => pick(iso)}
                    >
                      {Number(iso.slice(8))}
                    </button>
                  ) : (
                    <span key={`gap-${i}`} className="date-picker-gap" />
                  ),
                )}
              </div>
            ))}
          </div>

          <div className="date-picker-foot">
            <button
              type="button"
              className="btn btn-text btn-sm"
              disabled={!selectable(today)}
              onClick={() => pick(today)}
            >
              Hoy
            </button>
            {clearable && value ? (
              <button
                type="button"
                className="btn btn-text btn-sm"
                onClick={() => {
                  onChange("");
                  close(true);
                }}
              >
                Borrar
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}

/** 0 = lunes … 6 = domingo. */
function weekIndex(iso: string): number {
  const [y, m, d] = iso.split("-").map(Number);
  return (new Date(y, m - 1, d).getDay() + 6) % 7;
}

/** El mismo día en el mes de al lado (acotado al último día del mes). */
function shiftDay(iso: string, delta: number): string {
  const target = shiftMonthStart(monthStartOf(iso), delta);
  const [y, m] = target.split("-").map(Number);
  const last = new Date(y, m, 0).getDate();
  const day = Math.min(Number(iso.slice(8)), last);
  return `${target.slice(0, 8)}${String(day).padStart(2, "0")}`;
}

function CalendarGlyph() {
  return (
    <svg
      width={18}
      height={18}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="3.5" y="5" width="17" height="15.5" rx="2.5" />
      <path d="M3.5 9.5h17M8 3v4M16 3v4" />
    </svg>
  );
}
