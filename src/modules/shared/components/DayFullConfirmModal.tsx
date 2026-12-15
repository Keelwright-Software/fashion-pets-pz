"use client";

import { Modal, ModalHeader } from "./Modal";
import { PawPrintsSpinner } from "./PawPrintsSpinner";

interface DayFullConfirmModalProps {
  /** El mensaje de la API: "Ese día ya tiene el máximo de N mascotas para …". */
  message: string;
  submitting: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

// El cupo del día ya está lleno: se avisa y, si la usuaria confirma, la cita
// se agenda igual (pedido de la clienta, 2026-12-14). Cancelar no guarda nada.
export function DayFullConfirmModal({
  message,
  submitting,
  onConfirm,
  onCancel,
}: DayFullConfirmModalProps) {
  return (
    <Modal onClose={onCancel} blocking>
      <ModalHeader title="El día ya está lleno" />
      <p className="modal-body-text">{message}</p>
      <p className="modal-body-text mt-2">¿Agendar igual, por encima del cupo?</p>
      <div className="modal-actions">
        <button className="btn btn-ghost" onClick={onCancel} disabled={submitting}>
          Cancelar
        </button>
        <button className="btn btn-primary" onClick={onConfirm} disabled={submitting}>
          {submitting ? <PawPrintsSpinner /> : "Agendar igual"}
        </button>
      </div>
    </Modal>
  );
}
