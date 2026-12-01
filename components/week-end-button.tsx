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
  const dialog = useRef<HTMLDialogElement>(null);
  const [opening, setOpening] = useState({ count: 0, now: "" });
  const [done, setDone] = useState("");

  function open() {
    setOpening(({ count }) => ({ count: count + 1, now: parisDateTimeValue(new Date()) }));
    setDone("");
    dialog.current?.showModal();
  }

  return (
    <div className="week-end-action">
      <button className="btn btn-small" type="button" onClick={open}>
        <CalendarCheck size={14} /> Déclarer la fin de semaine
      </button>
      {done && (
        <span className="small plus" role="status">
          {done}
        </span>
      )}
      <dialog ref={dialog} className="modal" aria-labelledby="fin-de-semaine-titre">
        {/* Mounted anew at each opening: the field starts again from now, without the last refusal. */}
        {opening.count > 0 && (
          <WeekEndForm
            key={opening.count}
            now={opening.now}
            onCancel={() => dialog.current?.close()}
            onDone={(message) => {
              dialog.current?.close();
              setDone(message);
            }}
          />
        )}
      </dialog>
    </div>
  );
}

function WeekEndForm({
  now,
  onCancel,
  onDone,
}: {
  now: string;
  onCancel: () => void;
  onDone: (message: string) => void;
}) {
  const [state, action, pending] = useActionState<WeekEndState, FormData>(declareWeekEnd, null);

  useEffect(() => {
    if (state?.ok) onDone(state.message);
  }, [state, onDone]);

  return (
    <form action={action}>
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
        <button className="btn" type="button" onClick={onCancel}>
          Annuler
        </button>
        <button className="btn btn-primary" type="submit" disabled={pending}>
          <CalendarCheck size={16} /> Confirmer
        </button>
      </div>
    </form>
  );
}
