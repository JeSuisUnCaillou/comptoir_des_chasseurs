"use client";

import { X } from "lucide-react";
import { useRef, type ReactNode, type RefObject } from "react";

/**
 * A window over the bards' page (sending a song, changing one), so the album
 * never moves. A click on the backdrop or « Fermer » closes it.
 */
export function BardsDialog({
  dialog,
  label,
  children,
}: {
  dialog: RefObject<HTMLDialogElement | null>;
  label: string;
  children: ReactNode;
}) {
  return (
    <dialog
      ref={dialog}
      className="modal bardes-modal"
      aria-label={label}
      onClick={(event) => {
        if (event.target === event.currentTarget) dialog.current?.close();
      }}
    >
      <div className="bardes-modal-head">
        <h2>{label}</h2>
        <button className="bardes-icon" type="button" aria-label="Fermer" onClick={() => dialog.current?.close()}>
          <X size={18} />
        </button>
      </div>
      {children}
    </dialog>
  );
}

/** A button of the bards' header, and the window it opens. */
export function BardsModal({ label, icon, children }: { label: string; icon: ReactNode; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button className="btn btn-small" type="button" onClick={() => dialog.current?.showModal()}>
        {icon} {label}
      </button>
      <BardsDialog dialog={dialog} label={label}>
        {children}
      </BardsDialog>
    </>
  );
}
