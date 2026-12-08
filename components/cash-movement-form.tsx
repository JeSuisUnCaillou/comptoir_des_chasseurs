"use client";

import { ArrowDownToLine, ArrowUpFromLine, Plus } from "lucide-react";
import { type ReactNode, useActionState, useState } from "react";
import { recordCashMovement, type TransactionState } from "@/app/[boutique]/achat-vente/actions";
import { keepValues } from "@/components/keep-values";
import { isAmount, MAX_AMOUNT } from "@/lib/forms";
import { septims } from "@/lib/pricing";
import { gapToCount, LABEL_MAX, signedAmount } from "@/lib/transaction-kinds";

const COUNT_REASON = "Correction de caisse";
const REASONS = ["Salaires", "Apport du gérant", "Retrait du gérant", COUNT_REASON];

/**
 * Money in or out of the till alone, with a preview of the till after it.
 * Two exclusive ways: type the movement, or type what was counted in the
 * coffer and let the gap with the till make the movement.
 */
export function CashMovementForm({ balance, waiting }: { balance: number; waiting?: ReactNode }) {
  const [state, action, pending] = useActionState<TransactionState, FormData>(recordCashMovement, null);
  const [mode, setMode] = useState<"montant" | "comptage">("montant");
  const [counted, setCounted] = useState("");
  const [kind, setKind] = useState<"entree" | "sortie" | "">("");
  const [amount, setAmount] = useState("");
  const [label, setLabel] = useState("");
  const [tillPending, setTillPending] = useState(false);
  const counting = mode === "comptage";
  const countedValue = Number(counted);
  const countValid = counted !== "" && isAmount(countedValue);
  const gap = countValid ? gapToCount(balance, countedValue) : null;
  const effectiveKind = counting ? (gap?.kind ?? "") : kind;
  const value = counting ? (gap?.amount ?? 0) : Number(amount);

  function choose(next: "montant" | "comptage") {
    setMode(next);
    if (next === "comptage" && label === "") setLabel(COUNT_REASON);
    if (next === "montant" && label === COUNT_REASON) setLabel("");
  }
  // Septims not yet in the till, or not yet out of it, leave it as it is.
  const after = !(tillPending && !counting) && effectiveKind && Number.isInteger(value) && value > 0
    ? balance + signedAmount(effectiveKind, value)
    : null;

  return (
    <form onSubmit={keepValues(action)}>
      <fieldset className="mode-switch">
        <legend className="sr-only">Façon d&apos;inscrire</legend>
        <label className={!counting ? "checked" : undefined}>
          <input type="radio" name="mode" value="montant" checked={!counting} onChange={() => choose("montant")} />
          Saisir un montant
        </label>
        <label className={counting ? "checked" : undefined}>
          <input type="radio" name="mode" value="comptage" checked={counting} onChange={() => choose("comptage")} />
          Compter le coffre
        </label>
      </fieldset>
      {counting ? (
        <>
          {waiting}
          <div className="field">
            <label htmlFor="c-counted">Septims comptés dans le coffre</label>
            <input
              id="c-counted"
              name="counted"
              type="number"
              min={0}
              max={MAX_AMOUNT}
              step={1}
              required
              value={counted}
              onChange={(e) => setCounted(e.target.value)}
            />
          </div>
          {countValid && (
            <p className="count-gap" data-testid="ecart-coffre">
              {gap ? (
                <>
                  {gap.kind === "entree" ? <ArrowDownToLine size={18} /> : <ArrowUpFromLine size={18} />}
                  {gap.kind === "entree" ? "Entrée d'argent" : "Sortie d'argent"} : {septims(gap.amount)}
                </>
              ) : (
                "La caisse est juste : rien à inscrire."
              )}
            </p>
          )}
        </>
      ) : (
        <>
          <fieldset className="direction">
            <legend>Sens</legend>
            <label className={kind === "entree" ? "checked" : undefined}>
              <input
                type="radio"
                name="kind"
                value="entree"
                required
                checked={kind === "entree"}
                onChange={() => setKind("entree")}
              />
              <ArrowDownToLine size={20} /> Entrée d&apos;argent
            </label>
            <label className={kind === "sortie" ? "checked" : undefined}>
              <input
                type="radio"
                name="kind"
                value="sortie"
                checked={kind === "sortie"}
                onChange={() => setKind("sortie")}
              />
              <ArrowUpFromLine size={20} /> Sortie d&apos;argent
            </label>
          </fieldset>
          <div className="field">
            <label htmlFor="c-amount">Montant (septims)</label>
            <input
              id="c-amount"
              name="amount"
              type="number"
              min={1}
              max={MAX_AMOUNT}
              step={1}
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </div>
        </>
      )}
      <div className="tx-grid">
        <div className="field full">
          <label htmlFor="c-label">Motif</label>
          <input
            id="c-label"
            name="label"
            required
            maxLength={LABEL_MAX}
            list="c-reasons"
            placeholder="Salaires, apport…"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
          />
          <datalist id="c-reasons">
            {REASONS.map((r) => (
              <option key={r} value={r} />
            ))}
          </datalist>
        </div>
        <div className="field full">
          <label htmlFor="c-counterparty">Pour / de la part de (facultatif)</label>
          <input id="c-counterparty" name="counterparty" maxLength={100} />
        </div>
        <div className="field full">
          <label htmlFor="c-notes">Notes (facultatif)</label>
          <textarea id="c-notes" name="notes" rows={3} maxLength={500} />
        </div>
        {!counting && (
          <div className="field full">
            <label className="check">
              <input
                type="checkbox"
                name="tillPending"
                checked={tillPending}
                onChange={(e) => setTillPending(e.target.checked)}
              />{" "}
              {kind === "sortie" ? "Pas encore sorti de la caisse" : "Pas encore mis en caisse"}
            </label>
            <span className="small muted">Tu pourras le valider plus tard depuis le registre.</span>
          </div>
        )}
      </div>
      <p className="small muted" data-testid="apercu-caisse">
        Caisse actuelle : {septims(balance)}
        {after != null && (
          <>
            {" "}
            → après : <strong className={after >= 0 ? "plus" : "minus"}>{septims(after)}</strong>
          </>
        )}
        {tillPending && !counting && " (inchangée tant que l'argent n'est pas en caisse)"}
      </p>
      {state && (
        <p className="notice error" role="alert">
          {state.message}
        </p>
      )}
      <button className="btn btn-primary" type="submit" disabled={pending || (counting && countValid && !gap)}>
        <Plus size={16} /> Inscrire le mouvement
      </button>
    </form>
  );
}
