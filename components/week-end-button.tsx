"use client";

import { CalendarCheck } from "lucide-react";
import { useActionState, useEffect, useRef, useState } from "react";
import { declareWeekEnd, type WeekEndState } from "@/app/[boutique]/actions";
import { parisDateTimeValue } from "@/lib/dates";

/**
 * A gérant's button closing the week, below the till on the Grand livre: it
 * opens a window asking the date and hour of the end of the week, now by default.
 */
export function WeekEndButton() {
  const [state, action, pending] = useActionState<WeekEndState, FormData>(declareWeekEnd, null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [now, setNow] = useState("");

  // A declared end of the week closes the window; a refusal stays in it.
  useEffect(() => {
    if (state?.ok) dialog.current?.close();
  }, [state]);

  function open() {
    setNow(parisDateTimeValue(new Date()));
    dialog.current?.showModal();
  }

  return (
    <div className="week-end-action">
      <button className="btn btn-small" type="button" onClick={open}>
        <CalendarCheck size={14} /> Déclarer la fin de semaine
      </button>
      {state?.ok && (
        <span className="small plus" role="status">
          {state.message}
        </span>
      )}
      <dialog ref={dialog} className="modal" aria-labelledby="fin-de-semaine-titre">
        {/* Remounted at each opening, so the field starts again from now. */}
        <form key={now} action={action}>
          <h2 id="fin-de-semaine-titre">Déclarer la fin de semaine</h2>
          <p className="small muted">
            Les chiffres du Grand livre repartiront de zéro à cette date ; les totaux et le registre ne changent pas.
          </p>
          <div className="field">
            <label htmlFor="fin-de-semaine-date">Date et heure de la fin de semaine (heure de Paris)</label>
            <input id="fin-de-semaine-date" type="datetime-local" name="at" defaultValue={now} required />
          </div>
          {state && !state.ok && (
            <p className="small minus" role="alert">
              {state.message}
            </p>
          )}
          <div className="modal-actions">
            <button className="btn" type="button" onClick={() => dialog.current?.close()}>
              Annuler
            </button>
            <button className="btn btn-primary" type="submit" disabled={pending}>
              <CalendarCheck size={16} /> Confirmer
            </button>
          </div>
        </form>
      </dialog>
    </div>
  );
}
