"use client";

import { CalendarCheck } from "lucide-react";
import { useActionState } from "react";
import { declareWeekEnd, type WeekEndState } from "@/app/[boutique]/actions";

const asked = new Intl.DateTimeFormat("fr-FR", { dateStyle: "full", timeStyle: "short" });

/** A gérant's form closing the week, now or at a past date and hour, below the till on the Grand livre. */
export function WeekEndButton() {
  const [state, action, pending] = useActionState<WeekEndState, FormData>(declareWeekEnd, null);
  return (
    <form action={action} className="inline-form week-end-form">
      <label className="small muted week-end-at">
        Le (vide : maintenant)
        <input type="datetime-local" name="at" />
      </label>
      <button
        className="btn btn-small"
        type="submit"
        disabled={pending}
        onClick={(e) => {
          const at = (e.currentTarget.form?.elements.namedItem("at") as HTMLInputElement | null)?.value;
          const when = at ? ` au ${asked.format(new Date(at))}` : "";
          const question = `Déclarer la fin de semaine${when} ? Les chiffres du Grand livre repartiront de zéro ; les totaux et le registre ne changent pas.`;
          if (!window.confirm(question)) e.preventDefault();
        }}
      >
        <CalendarCheck size={14} /> Déclarer la fin de semaine
      </button>
      {state && (
        <span className={`small ${state.ok ? "plus" : "minus"}`} role={state.ok ? "status" : "alert"}>
          {state.message}
        </span>
      )}
    </form>
  );
}
