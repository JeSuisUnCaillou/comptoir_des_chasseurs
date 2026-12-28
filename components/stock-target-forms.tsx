"use client";

import { useActionState, useState } from "react";
import { saveStockTargets, type StockTargetsState } from "@/app/[boutique]/etat-des-stocks/actions";
import { NewContractLines, type ContractProduct, type NewLine } from "@/components/contract-forms";
import { keepValues } from "@/components/keep-values";
import { STOCK_TARGETS_MAX } from "@/lib/forms";
import type { StockTarget } from "@/lib/stock-targets";

const WORDS = {
  heading: "Marchandises suivies",
  empty: "Aucune marchandise suivie.",
  quantity: "Stock voulu",
  max: STOCK_TARGETS_MAX,
};

/**
 * The lines of the État des stocks, all saved at once: each its merchandises
 * (« Accepter aussi » adds one, their stock added up) and the stock wanted,
 * in the order the card shows them (each line's handle moves it).
 */
export function StockTargetsForm({ targets, products }: { targets: StockTarget[]; products: ContractProduct[] }) {
  const [state, action, pending] = useActionState<StockTargetsState, FormData>(saveStockTargets, null);
  const [lines, setLines] = useState<NewLine[]>(() =>
    targets.length > 0
      ? targets.map((t, key) => ({ key, productIds: t.choices.map((c) => c.productId), quantity: String(t.quantity) }))
      : [{ key: 0, productIds: [null], quantity: "" }],
  );
  return (
    <form onSubmit={keepValues(action)} aria-label="État des stocks">
      <NewContractLines products={products} lines={lines} setLines={setLines} words={WORDS} stockOnly sortable />
      <button className="btn btn-primary" type="submit" disabled={pending}>
        Enregistrer
      </button>
      {/* Saved, it goes back to the Grand livre: only a refusal shows here. */}
      {state && (
        <p className="small minus" role="alert" style={{ margin: "6px 0 0" }}>
          {state.message}
        </p>
      )}
    </form>
  );
}
