"use client";

import { CloseIcon } from "./CloseIcon";
import { ErrorIcon } from "./ErrorIcon";
import { Modal } from "./Modal";

interface ErrorModalProps {
  title?: string;
  message: string;
  onClose: () => void;
  /** Texto del botón principal, que también cierra el modal. */
  actionLabel?: string;
}

// Modal genérico para errores bloqueantes (login, llamadas a la API, etc.) —
// reusa Modal en vez de un mensaje inline por pantalla. Todo centrado
// (ícono, título, texto, botón) en vez del layout título-izq/cerrar-der
// de ModalHeader, que acá no aplica.
export function ErrorModal({
  title = "Algo salió mal",
  message,
  onClose,
  actionLabel = "Entendido",
}: ErrorModalProps) {
  return (
    <Modal onClose={onClose}>
      <div className="error-modal-head">
        <button className="modal-close" onClick={onClose} aria-label="Cerrar">
          <CloseIcon size={18} />
        </button>
        <div className="error-modal-icon">
          <ErrorIcon />
        </div>
        <h2 className="text-h2">{title}</h2>
      </div>
      <p className="modal-body-text mt-3 text-center">{message}</p>
      <div className="modal-actions modal-actions-center">
        <button className="btn btn-primary" onClick={onClose}>
          {actionLabel}
        </button>
      </div>
    </Modal>
  );
}
