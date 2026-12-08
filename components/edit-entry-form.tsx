"use client";

import { Save } from "lucide-react";
import { Fragment, useActionState, useState } from "react";
import { editEntry, type TransactionState } from "@/app/[boutique]/achat-vente/actions";
import { MAX_AMOUNT } from "@/lib/forms";
import { formatNumber, septims } from "@/lib/pricing";
import { isCashKind, LABEL_MAX, signedAmount } from "@/lib/transaction-kinds";
import type { TransactionKind } from "@/lib/db/schema";

type Line = { id: number; label: string; quantity: number; amount: number };

/**
 * The label and the septims of each line still counted of an entry, to
 * change; the stock does not move. Shows the entry's new total as it is typed.
 */
export function EditEntryForm({
  id,
  kind,
  lines,
  back,
}: {
  id: number;
  kind: TransactionKind;
  lines: Line[];
  /** The page of the shop to come back to, the register when null. */
  back: string | null;
}) {
  const [state, action, pending] = useActionState<TransactionState, FormData>(editEntry, null);
  const [amounts, setAmounts] = useState(() => lines.map((l) => String(l.amount)));
  const [labels, setLabels] = useState(() => lines.map((l) => l.label));
  const cash = isCashKind(kind);
  const total = amounts.reduce((sum, a) => sum + (Number(a) || 0), 0);
  const before = lines.reduce((sum, l) => sum + l.amount, 0);
  return (
    <form action={action}>
      <input type="hidden" name="id" value={id} />
      {back && <input type="hidden" name="retour" value={back} />}
      <div className="tx-grid">
        {lines.map((line, i) => (
          // One row a line: its label, then its septims.
          <Fragment key={line.id}>
            <div className="field">
              <label htmlFor={`l-${line.id}`}>{cash ? "Motif" : "Libellé"}</label>
              <input type="hidden" name="lineId" value={line.id} />
              <input
                id={`l-${line.id}`}
                name="label"
                required
                maxLength={LABEL_MAX}
                value={labels[i]}
                onChange={(e) => setLabels((all) => all.map((l, j) => (j === i ? e.target.value : l)))}
              />
              {labels[i].trim() !== line.label && <span className="small muted">Avant : {line.label}</span>}
            </div>
            <div className="field">
              <label htmlFor={`m-${line.id}`}>
                {cash ? `${line.label} (septims)` : `${formatNumber(line.quantity)} × ${line.label} (septims)`}
              </label>
              <input
                id={`m-${line.id}`}
                name="amount"
                type="number"
                inputMode="numeric"
                min={cash ? 1 : 0}
                max={MAX_AMOUNT}
                step={1}
                required
                value={amounts[i]}
                onChange={(e) => setAmounts((all) => all.map((a, j) => (j === i ? e.target.value : a)))}
              />
              {Number(amounts[i]) !== line.amount && (
                <span className="small muted">Avant : {septims(line.amount)}</span>
              )}
            </div>
          </Fragment>
        ))}
      </div>
      {lines.length > 1 && (
        <p className="row-actions">
          <button
            className="btn btn-small btn-ghost"
            type="button"
            onClick={() => setAmounts(lines.map(() => "0"))}
          >
            Tout mettre à 0
          </button>
        </p>
      )}
      <p className="small muted" data-testid="nouveau-total">
        Total : {septims(signedAmount(kind, before), { signed: true })} → après :{" "}
        <strong>{septims(signedAmount(kind, total), { signed: true })}</strong>
      </p>
      {state && !state.ok && (
        <p className="notice error" role="alert">
          {state.message}
        </p>
      )}
      <button className="btn btn-primary" type="submit" disabled={pending}>
        <Save size={16} /> Enregistrer l&apos;écriture
      </button>
    </form>
  );
}
