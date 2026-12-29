"use client";

import { Archive, ArchiveRestore } from "lucide-react";
import { useActionState, useState } from "react";
import { saveProduct, type ProductFormState } from "@/app/[boutique]/marchandises/actions";
import type { Product } from "@/lib/db/schema";
import { CategorySelect, defaultCategory, type CategoryChoice } from "@/components/category-select";
import { AliasField } from "@/components/alias-field";
import { keepValues } from "@/components/keep-values";
import { ProductPriceFields, type GroupChoice } from "@/components/product-price-fields";

/** `from`: the form was opened from the Marchandises page or the merchandise's page, which saving goes back to. */
export function ProductForm({
  product,
  aliases = [],
  groups,
  categories,
  from,
}: {
  product?: Product & { privileged: { groupId: number; price: number }[] };
  /** The game names tied to it, normalized. */
  aliases?: string[];
  /** The shop's privileged groups, a price field each. */
  groups: GroupChoice[];
  categories: CategoryChoice[];
  from?: "inventaire" | "fiche";
}) {
  const [state, action, pending] = useActionState<ProductFormState, FormData>(saveProduct, null);
  const [categoryId, setCategoryId] = useState(product?.categoryId ?? defaultCategory(categories));
  const hides = categories.some((c) => c.id === categoryId && c.hides);

  return (
    <form onSubmit={keepValues(action)}>
      {product && <input type="hidden" name="id" value={product.id} />}
      {from && <input type="hidden" name="depuis" value={from} />}
      <div className="form-grid">
        <div className="field span-2">
          <label htmlFor="f-name">Nom</label>
          <input id="f-name" name="name" required maxLength={100} defaultValue={product?.name} />
        </div>
        <CategorySelect id="f-category" categories={categories} value={categoryId} onChange={setCategoryId} />
        <div className="field">
          <label htmlFor="f-unit">Unité (au singulier)</label>
          <input id="f-unit" name="unit" maxLength={30} defaultValue={product?.unit ?? "pièce"} />
        </div>
      </div>

      <AliasField id="f-aliases" initial={aliases} />

      <ProductPriceFields id="f" hides={hides} product={product} groups={groups} />

      <div className="check-with-hint" style={{ marginTop: 14 }}>
        <label className="check">
          <input
            type="checkbox"
            name="outsideActivity"
            defaultChecked={product?.outsideActivity}
            aria-describedby="f-outside-activity-hint"
          />{" "}
          Hors activité des membres
        </label>
        <p id="f-outside-activity-hint" className="small muted">
          Ses ventes, achats et mouvements ne comptent dans la participation de personne.
        </p>
      </div>

      {product?.archived && <input type="hidden" name="archived" value="on" />}

      {state?.error && (
        <p className="notice error" role="alert">
          {state.error}
        </p>
      )}
      <div className="move-actions" style={{ marginTop: 18 }}>
        <button className="btn btn-primary" type="submit" disabled={pending}>
          {product ? "Enregistrer la marchandise" : "Ajouter la marchandise"}
        </button>
        {/* Saves what was typed too, and hides the merchandise from the Marchandises page and the choices, or brings it back. */}
        {product && (
          <button className="btn" type="submit" name="archive" value={product.archived ? "0" : "1"} disabled={pending}>
            {product.archived ? <ArchiveRestore size={16} /> : <Archive size={16} />}
            {product.archived ? "Restaurer" : "Archiver"}
          </button>
        )}
      </div>
    </form>
  );
}
