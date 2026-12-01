"use client";

import { useActionState, useRef, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import {
  cancelFabrication,
  deleteRecipe,
  finishFabrication,
  saveRecipe,
  startFabrication,
  type RecipeFormState,
} from "@/app/[boutique]/recettes/actions";
import { focusCombobox } from "@/components/combobox";
import { keepValues } from "@/components/keep-values";
import { ProductCombobox } from "@/components/product-combobox";
import { MAX_QUANTITY } from "@/lib/forms";
import { plural } from "@/lib/pricing";
import { FABRICATION_TIMES_MAX, RECIPE_LINES_MAX } from "@/lib/recipe-rules";

type ProductChoice = { id: number; name: string; unit: string; aliases?: readonly string[] };
/** A line of a recipe; `archived` names the archived merchandise it must replace. */
type Line = { productId: number | null; quantity: number; archived?: string };

function Status({ state }: { state: RecipeFormState }) {
  if (!state) return null;
  return (
    <p
      className={`small ${state.ok ? "plus" : "minus"}`}
      role={state.ok ? "status" : "alert"}
      style={{ margin: "6px 0 0" }}
    >
      {state.message}
    </p>
  );
}

/**
 * The resources or the products of a recipe being written, one merchandise
 * per line with its quantity for one fabrication. Sent as `<field>Id` and
 * `<field>Quantity`, in order.
 */
function RecipeLines({
  field,
  title,
  noun,
  products,
  initial,
}: {
  field: "input" | "output";
  title: string;
  noun: string;
  products: ProductChoice[];
  initial: Line[];
}) {
  const start: Line[] = initial.length > 0 ? initial : [{ productId: null, quantity: 1 }];
  const [lines, setLines] = useState<(Line & { key: number })[]>(start.map((l, key) => ({ key, ...l })));
  const nextKey = useRef(start.length);
  const choices = products.map((p) => ({ id: p.id, name: `${p.name} (${p.unit})`, aliases: p.aliases }));
  const add = () => {
    const key = nextKey.current++;
    setLines((all) => [...all, { key, productId: null, quantity: 1 }]);
    // Once the new line is drawn, the cursor waits in its merchandise.
    setTimeout(() => focusCombobox(`${field}-${key}-product`));
  };
  return (
    <fieldset className="recipe-side" aria-label={title}>
      <legend>{title}</legend>
      {lines.map((line, index) => {
        const id = `${field}-${line.key}`;
        return (
          <fieldset key={line.key} className="tx-line" aria-label={`${noun} ${index + 1}`}>
            <div className="contract-new-line">
              <div className="field">
                <label htmlFor={`${id}-product`}>Marchandise</label>
                <ProductCombobox
                  id={`${id}-product`}
                  name={`${field}Id`}
                  required
                  placeholder="Choisir ou taper un nom…"
                  products={choices}
                  value={line.productId}
                  onChange={(productId) =>
                    setLines((all) =>
                      all.map((l) => (l.key === line.key ? { ...l, productId, archived: undefined } : l)),
                    )
                  }
                />
                {line.archived && (
                  <p className="small minus" style={{ margin: "4px 0 0" }}>
                    {line.archived} est archivée : choisis une autre marchandise, ou retire la ligne.
                  </p>
                )}
              </div>
              <div className="field">
                <label htmlFor={`${id}-quantity`}>Quantité</label>
                <input
                  id={`${id}-quantity`}
                  name={`${field}Quantity`}
                  type="number"
                  min={1}
                  max={MAX_QUANTITY}
                  step={1}
                  required
                  defaultValue={line.quantity ?? undefined}
                />
              </div>
              <button
                type="button"
                className="icon-btn tx-remove"
                title={`Retirer ce ${noun.toLowerCase()}`}
                aria-label={`Retirer ${noun.toLowerCase()} ${index + 1}`}
                disabled={lines.length === 1}
                onClick={() => setLines((all) => all.filter((l) => l.key !== line.key))}
              >
                <Trash2 size={16} />
              </button>
            </div>
          </fieldset>
        );
      })}
      <button
        type="button"
        className="btn btn-small"
        disabled={lines.length >= RECIPE_LINES_MAX}
        title={lines.length >= RECIPE_LINES_MAX ? `${RECIPE_LINES_MAX} au plus` : undefined}
        onClick={add}
      >
        <Plus size={14} /> Ajouter {field === "input" ? "une ressource" : "un produit"}
      </button>
    </fieldset>
  );
}

/** A recipe: the resources it takes and the products it makes, for one fabrication. */
export function RecipeForm({
  recipe,
  products,
}: {
  recipe?: { id: number; inputs: Line[]; outputs: Line[] };
  products: ProductChoice[];
}) {
  const [state, action, pending] = useActionState<RecipeFormState, FormData>(saveRecipe, null);
  return (
    <form onSubmit={keepValues(action)} aria-label="La recette">
      {recipe && <input type="hidden" name="id" value={recipe.id} />}
      <p className="small muted">
        La recette porte le nom de son premier produit. Les quantités sont celles d&apos;une fabrication ; on choisit
        combien de fois en la lançant.
      </p>
      <RecipeLines
        field="input"
        title="Ressources prises"
        noun="Ressource"
        products={products}
        initial={recipe?.inputs ?? []}
      />
      <RecipeLines
        field="output"
        title="Produits fabriqués"
        noun="Produit"
        products={products}
        initial={recipe?.outputs ?? []}
      />
      <button className="btn btn-primary" type="submit" disabled={pending}>
        {recipe ? "Enregistrer la recette" : "Créer la recette"}
      </button>
      <Status state={state} />
    </form>
  );
}

export function DeleteRecipeButton({ id, name }: { id: number; name: string }) {
  return (
    <form action={deleteRecipe}>
      <input type="hidden" name="id" value={id} />
      <button
        className="btn btn-small minus"
        type="submit"
        onClick={(e) => {
          if (!window.confirm(`Supprimer la recette ${name} ? Ses fabrications en cours restent.`)) e.preventDefault();
        }}
      >
        Supprimer la recette
      </button>
    </form>
  );
}

/** Step 1 of a recipe: how many times, then its resources leave the stock. */
export function StartFabricationForm({
  recipeId,
  name,
  possible,
  archived,
}: {
  recipeId: number;
  name: string;
  possible: number;
  /** An archived merchandise of the recipe, which keeps it from being made. */
  archived?: string;
}) {
  const [state, action, pending] = useActionState<RecipeFormState, FormData>(startFabrication, null);
  const id = `times-${recipeId}`;
  return (
    <form onSubmit={keepValues(action)} className="recipe-start" aria-label={`Fabriquer ${name}`}>
      <div className="field">
        <label htmlFor={id}>Combien de fois</label>
        <input
          id={id}
          name="times"
          type="number"
          min={1}
          max={FABRICATION_TIMES_MAX}
          step={1}
          required
          defaultValue={1}
        />
      </div>
      <input type="hidden" name="recipeId" value={recipeId} />
      <button className="btn btn-primary" type="submit" disabled={pending}>
        Prendre les ressources
      </button>
      <Status state={state} />
      {possible === 0 && !state && (
        <p className="small muted recipe-start-note">
          {archived
            ? `${archived} est archivée : modifie la recette pour la remplacer.`
            : "Pas assez de ressources en stock pour l'instant."}
        </p>
      )}
    </form>
  );
}

/**
 * Step 2 of a fabrication: the units it made of each product, the recipe's
 * by default, then they enter the stock.
 */
export function FinishFabricationForm({
  id,
  name,
  products,
}: {
  id: number;
  name: string;
  products: { productId: number; productName: string; unit: string; quantity: number }[];
}) {
  const [state, action, pending] = useActionState<RecipeFormState, FormData>(finishFabrication, null);
  return (
    <form onSubmit={keepValues(action)} className="recipe-finish" aria-label={`Poser ${name} dans l'inventaire`}>
      <input type="hidden" name="id" value={id} />
      <ul className="contract-lines">
        {products.map((p) => {
          const field = `made-${id}-${p.productId}`;
          return (
            <li key={p.productId} className="recipe-made">
              <label htmlFor={field}>{p.productName}</label>
              <span className="recipe-made-qty">
                <input type="hidden" name="productId" value={p.productId} />
                <input
                  id={field}
                  name="quantity"
                  type="number"
                  min={0}
                  max={MAX_QUANTITY}
                  step={1}
                  required
                  defaultValue={p.quantity}
                />
                <span className="small muted">{plural(p.unit, p.quantity)}</span>
              </span>
            </li>
          );
        })}
      </ul>
      <button className="btn btn-primary" type="submit" disabled={pending}>
        Poser dans l&apos;inventaire
      </button>
      <Status state={state} />
    </form>
  );
}

/** Cancels a fabrication under way: its resources come back to the stock. */
export function CancelFabricationButton({ id, name }: { id: number; name: string }) {
  const [state, action, pending] = useActionState<RecipeFormState, FormData>(cancelFabrication, null);
  return (
    <form
      onSubmit={(e) => {
        if (!window.confirm(`Annuler la fabrication ${name} ? Les ressources prises reviennent au stock.`)) {
          e.preventDefault();
          return;
        }
        keepValues(action)(e);
      }}
    >
      <input type="hidden" name="id" value={id} />
      <button className="btn btn-small btn-ghost" type="submit" disabled={pending}>
        Annuler la fabrication
      </button>
      <Status state={state} />
    </form>
  );
}
