"use client";

import { useActionState, useRef, useState, type Dispatch, type ReactNode, type SetStateAction } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import {
  addLineChoice,
  contractStep,
  deleteContract,
  editContractLine,
  removeLineChoice,
  saveContract,
  saveContractLine,
  type ContractFormState,
} from "@/app/[boutique]/contrats/actions";
import { keepValues } from "@/components/keep-values";
import type { ContractDraft, ContractLine } from "@/lib/contracts";
import { focusCombobox } from "@/components/combobox";
import { SortableLines } from "@/components/sortable-lines";
import { ProductCombobox } from "@/components/product-combobox";
import { appliedRate, formatNumber, plural, rate, saleValue, septims } from "@/lib/pricing";
import type { CategorizedProduct } from "@/lib/products";
import {
  CONTRACT_CLIENT_MAX,
  CONTRACT_LINE_CHOICES_MAX,
  CONTRACT_LINES_MAX,
  CONTRACT_NAME_MAX,
  MAX_AMOUNT,
  MAX_QUANTITY,
} from "@/lib/forms";

/** A merchandise a contract can ask for, with what the form shows of it: its stock and its sale tariff. */
export type ContractProduct = Pick<
  CategorizedProduct,
  | "id"
  | "name"
  | "unit"
  | "stock"
  | "buyPrice"
  | "buyQty"
  | "sellPrice"
  | "sellQty"
  | "bulkMin"
  | "bulkPrice"
  | "bulkQty"
> & { aliases?: readonly string[] };

/** "Biche (peau)": the unit tells which merchandise, as in the other contract forms. */
function withUnits(products: ContractProduct[]) {
  return products.map((p) => ({
    id: p.id,
    name: `${p.name} (${p.unit})`,
    aliases: p.aliases,
  }));
}

/** A whole quantity above zero, or 0 while the field holds none. */
function wholeQuantity(typed: string) {
  const n = Number(typed);
  return Number.isInteger(n) && n > 0 ? n : 0;
}

/** Under a picked merchandise, as on a sale: its stock and the sale price for that quantity. */
function ProductFigures({
  product,
  quantity,
  stockOnly,
}: {
  product: ContractProduct;
  quantity: number;
  stockOnly?: boolean;
}) {
  const r = appliedRate(product, "vente", quantity || 1);
  return (
    <>
      <span className="small muted" data-testid="stock-dispo">
        En stock :{" "}
        <strong className="tx-figure">
          {formatNumber(product.stock)} {plural(product.unit, product.stock)}
        </strong>
      </span>
      {!stockOnly && (
        <span className="small muted" data-testid="prix-de-vente">
          Prix de vente :{" "}
          {r ? (
            <>
              <strong className="tx-figure">{rate(r.price, r.qty)}</strong>
              {r.bulk ? " (prix de gros)" : ""}
            </>
          ) : (
            "aucun tarif"
          )}
        </span>
      )}
    </>
  );
}

/** Under a contract's price: what its merchandises would sell for. */
function SaleValueHint({ value, unpriced }: ReturnType<typeof saleValue>) {
  return (
    <span id="c-price-value" className="small muted" data-testid="valeur-a-la-vente">
      Valeur à la vente : <strong className="tx-figure">{septims(value)}</strong>
      {unpriced > 0 && ` (${unpriced} sans tarif)`}
    </span>
  );
}

/** A line of a contract being written: its merchandises, its own first; the quantity is kept as typed. */
export type NewLine = { key: number; productIds: (number | null)[]; quantity: string };

/** What the lines of a new contract say; the État des stocks says its own. */
const CONTRACT_WORDS = {
  heading: "Marchandises demandées",
  empty: "Aucune marchandise : tu pourras en ajouter depuis sa fiche.",
  quantity: "Quantité demandée",
  max: CONTRACT_LINES_MAX,
};

/**
 * The merchandises of a contract line being written: its own, then each other
 * one it takes too (« ou »), with a bin. « Accepter aussi », right of the
 * last one's figures, adds one once that one is picked.
 * Sent as `productId-<index>` fields, in order.
 */
function LineChoices({
  id,
  index,
  products,
  productIds,
  quantity,
  onChange,
  stockOnly,
}: {
  id: string;
  index: number;
  products: ContractProduct[];
  productIds: (number | null)[];
  quantity: number;
  onChange: (productIds: (number | null)[]) => void;
  /** Its stock only, never its sale price. */
  stockOnly?: boolean;
}) {
  const choices = withUnits(products);
  const set = (i: number, productId: number | null) => onChange(productIds.map((p, j) => (j === i ? productId : p)));
  const add = () => {
    onChange([...productIds, null]);
    setTimeout(() => focusCombobox(`${id}-product-${productIds.length}`));
  };
  return (
    <div className="field">
      {productIds.map((productId, i) => {
        const product = products.find((p) => p.id === productId);
        const fieldId = i === 0 ? `${id}-product` : `${id}-product-${i}`;
        return (
          <div key={i} className={i === 0 ? "contract-choice" : "contract-choice contract-choice-or"}>
            <label htmlFor={fieldId}>{i === 0 ? "Marchandise" : "Ou"}</label>
            <div className="contract-choice-field">
              <ProductCombobox
                id={fieldId}
                name={`productId-${index}`}
                required
                placeholder="Choisir ou taper un nom…"
                products={choices}
                value={productId}
                onChange={(picked) => set(i, picked ?? null)}
              />
              {i > 0 && (
                <button
                  type="button"
                  className="icon-btn"
                  title="Retirer cette marchandise"
                  aria-label={`Retirer ${product?.name ?? "cette marchandise"} de la ligne`}
                  onClick={() => onChange(productIds.filter((_, j) => j !== i))}
                >
                  <Trash2 size={16} />
                </button>
              )}
            </div>
            {product && (
              <div className="contract-choice-foot">
                <div className="contract-choice-figures">
                  <ProductFigures product={product} quantity={quantity} stockOnly={stockOnly || productIds.length > 1} />
                </div>
                {i === productIds.length - 1 && productIds.length < CONTRACT_LINE_CHOICES_MAX && (
                  <button type="button" className="btn btn-small btn-ghost" onClick={add}>
                    <Plus size={14} /> Accepter aussi
                  </button>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

/**
 * The merchandises of a contract being written, one line each: picked from the
 * shop's merchandises, with the quantity asked. Sent as productId and quantity
 * fields, in order.
 */
export function NewContractLines({
  products,
  lines,
  setLines,
  words = CONTRACT_WORDS,
  stockOnly,
  sortable,
}: {
  products: ContractProduct[];
  lines: NewLine[];
  setLines: Dispatch<SetStateAction<NewLine[]>>;
  words?: typeof CONTRACT_WORDS;
  /** Its merchandises show their stock only, never their sale price. */
  stockOnly?: boolean;
  /** Its lines are put in order by a handle, sent in that order. */
  sortable?: boolean;
}) {
  const nextKey = useRef(lines.length);
  const update = (key: number, change: Partial<NewLine>) =>
    setLines((all) => all.map((l) => (l.key === key ? { ...l, ...change } : l)));
  const add = () => {
    const key = nextKey.current++;
    setLines((all) => [...all, { key, productIds: [null], quantity: "" }]);
    // Once the new line is drawn, the cursor waits in its merchandise.
    setTimeout(() => focusCombobox(`n-${key}-product`));
  };
  const fieldset = (line: NewLine, index: number, handle?: ReactNode) => {
    const id = `n-${line.key}`;
    return (
      <fieldset key={line.key} className="tx-line" aria-label={`Marchandise ${index + 1}`}>
        <div className={handle ? "contract-new-line has-handle" : "contract-new-line"}>
          {handle && <div className="contract-line-handle">{handle}</div>}
          <LineChoices
            id={id}
            index={index}
            products={products}
            productIds={line.productIds}
            quantity={wholeQuantity(line.quantity)}
            onChange={(productIds) => update(line.key, { productIds })}
            stockOnly={stockOnly}
          />
          <div className="field">
            <label htmlFor={`${id}-quantity`}>{words.quantity}</label>
            <input
              id={`${id}-quantity`}
              name="quantity"
              type="number"
              min={1}
              max={MAX_QUANTITY}
              step={1}
              required
              value={line.quantity}
              onChange={(ev) => update(line.key, { quantity: ev.target.value })}
            />
          </div>
          <button
            type="button"
            className="icon-btn tx-remove"
            title="Retirer cette marchandise"
            aria-label={`Retirer la marchandise ${index + 1}`}
            onClick={() => setLines((all) => all.filter((l) => l.key !== line.key))}
          >
            <Trash2 size={16} />
          </button>
        </div>
      </fieldset>
    );
  };
  return (
    <div className="contract-new-lines">
      <h3>{words.heading}</h3>
      {lines.length === 0 && <p className="small muted">{words.empty}</p>}
      {sortable ? (
        <SortableLines lines={lines} setLines={setLines}>
          {(line, index, handle) => fieldset(line, index, handle)}
        </SortableLines>
      ) : (
        lines.map((line, index) => fieldset(line, index))
      )}
      <button
        type="button"
        className="btn btn-small contract-add-line"
        disabled={lines.length >= words.max}
        title={lines.length >= words.max ? `${words.max} marchandises au plus` : undefined}
        onClick={add}
      >
        <Plus size={14} /> Ajouter une marchandise
      </button>
    </div>
  );
}

function Status({ state }: { state: ContractFormState }) {
  if (!state) return null;
  return (
    <p className={`small ${state.ok ? "plus" : "minus"}`} role={state.ok ? "status" : "alert"} style={{ margin: "6px 0 0" }}>
      {state.message}
    </p>
  );
}

/**
 * A contract's name, client and day; a new one (`products` given) also takes
 * its merchandises, filled in from `draft` when it copies another. Under its
 * price, what its merchandises would sell for: worked out as they are picked
 * on a new one, given (`value`) for one already written.
 */
export function ContractForm({
  contract,
  products,
  draft,
  value,
}: {
  contract?: {
    id: number;
    name: string;
    client: string;
    dueOn: string | null;
    price: number | null;
    delivered: boolean;
    deliverableByAll: boolean;
  };
  products?: ContractProduct[];
  draft?: ContractDraft;
  value?: ReturnType<typeof saleValue>;
}) {
  const [state, action, pending] = useActionState<ContractFormState, FormData>(saveContract, null);
  const filled = contract ?? draft;
  const [lines, setLines] = useState<NewLine[]>(() =>
    draft
      ? draft.lines.map((l, key) => ({
          key,
          productIds: l.productIds,
          quantity: String(l.quantity),
        }))
      : [{ key: 0, productIds: [null], quantity: "" }],
  );
  // A line counts once its merchandise and quantity are filled in; it is worth what its own merchandise sells for.
  const picked = lines.flatMap((l) => {
    const quantity = wholeQuantity(l.quantity);
    return l.productIds[0] != null && quantity > 0
      ? [{ product: products?.find((p) => p.id === l.productIds[0]), quantity }]
      : [];
  });
  const shownValue = value ?? (products && picked.length > 0 ? saleValue(picked) : undefined);
  // A new contract's price follows what its merchandises sell for until one is typed; a copy keeps its own.
  const [typedPrice, setTypedPrice] = useState<string | null>(() =>
    contract || filled?.price != null ? String(filled?.price ?? "") : null,
  );
  const price = typedPrice ?? (shownValue && shownValue.value > 0 ? String(shownValue.value) : "");
  return (
    <form onSubmit={keepValues(action)} aria-label="Le contrat">
      {contract && <input type="hidden" name="id" value={contract.id} />}
      <div className="form-grid">
        <div className="field span-2">
          <label htmlFor="c-name">Nom du contrat</label>
          <input
            id="c-name"
            name="name"
            required
            maxLength={CONTRACT_NAME_MAX}
            defaultValue={filled?.name}
            placeholder="ex. Commande de la semaine"
          />
        </div>
        <div className="field">
          <label htmlFor="c-client">Client</label>
          <input
            id="c-client"
            name="client"
            maxLength={CONTRACT_CLIENT_MAX}
            defaultValue={filled?.client}
            placeholder="ex. Jarl de Vendeaume"
          />
        </div>
        <div className="field">
          <label htmlFor="c-due">Échéance</label>
          <input id="c-due" name="dueOn" type="date" defaultValue={filled?.dueOn ?? ""} />
        </div>
        <div className="field">
          <label htmlFor="c-price">Prix (septims)</label>
          <input
            id="c-price"
            name="price"
            type="number"
            min={0}
            max={MAX_AMOUNT}
            step={1}
            value={price}
            onChange={(ev) => setTypedPrice(ev.target.value)}
            aria-describedby={shownValue ? "c-price-help c-price-value" : "c-price-help"}
          />
          <span id="c-price-help" className="small muted">
            {contract?.delivered
              ? "Le changer change aussi sa vente au registre."
              : "Ce qu'on nous paiera à la livraison."}
          </span>
          {shownValue && <SaleValueHint {...shownValue} />}
        </div>
      </div>
      {contract?.delivered ? (
        // Delivered, it is no more to deliver: the box keeps what it said.
        contract.deliverableByAll && <input type="hidden" name="deliverableByAll" value="on" />
      ) : (
        <label className="check">
          <input type="checkbox" name="deliverableByAll" defaultChecked={filled?.deliverableByAll} /> Livrable par tous
          les employés
        </label>
      )}
      {!contract && products && <NewContractLines products={products} lines={lines} setLines={setLines} />}
      <button className="btn btn-primary" type="submit" disabled={pending}>
        {contract ? "Enregistrer le contrat" : "Créer le contrat"}
      </button>
      <Status state={state} />
    </form>
  );
}

export function ContractLineForm({ contractId, products }: { contractId: number; products: ContractProduct[] }) {
  const [state, action, pending] = useActionState<ContractFormState, FormData>(saveContractLine, null);
  const [productIds, setProductIds] = useState<(number | null)[]>([null]);
  const [quantity, setQuantity] = useState("");
  // Saved, the form starts over empty.
  const [savedAt, setSavedAt] = useState<number | null>(null);
  if (state?.ok && state.at != null && state.at !== savedAt) {
    setSavedAt(state.at);
    setProductIds([null]);
    setQuantity("");
  }
  return (
    <form onSubmit={keepValues(action)} key={state?.ok ? state.at : "form"} aria-label="Demander une marchandise">
      <input type="hidden" name="contractId" value={contractId} />
      <div className="form-grid">
        <div className="span-2">
          <LineChoices
            id="l"
            index={0}
            products={products}
            productIds={productIds}
            quantity={wholeQuantity(quantity)}
            onChange={setProductIds}
          />
        </div>
        <div className="field">
          <label htmlFor="l-quantity">Quantité demandée</label>
          <input
            id="l-quantity"
            name="quantity"
            type="number"
            min={1}
            max={MAX_QUANTITY}
            step={1}
            required
            value={quantity}
            onChange={(ev) => setQuantity(ev.target.value)}
          />
        </div>
      </div>
      <button className="btn" type="submit" disabled={pending}>
        Enregistrer la marchandise
      </button>
      <Status state={state} />
    </form>
  );
}

/**
 * On a contract's page, under a line already asked: each merchandise it
 * takes besides its own, with its bin, then its buttons and « Accepter
 * aussi », which opens a field to pick one more.
 */
export function LineChoicesEditor({
  contractId,
  line,
  products,
  children,
}: {
  contractId: number;
  line: ContractLine;
  products: ContractProduct[];
  /** The line's other buttons (« Retirer »), beside « Accepter aussi ». */
  children?: ReactNode;
}) {
  const [state, action, pending] = useActionState<ContractFormState, FormData>(addLineChoice, null);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [productId, setProductId] = useState<number | null>(null);
  const fieldId = `l-${line.id}-or`;
  // Accepted, the field closes.
  const [savedAt, setSavedAt] = useState<number | null>(null);
  if (state?.ok && state.at != null && state.at !== savedAt) {
    setSavedAt(state.at);
    setOpen(false);
    setProductId(null);
  }
  const others = line.choices.slice(1);
  if (editing) {
    return <LineEditForm contractId={contractId} line={line} products={products} onDone={() => setEditing(false)} />;
  }
  return (
    <div className="contract-line-actions">
      {others.length > 0 && (
        <div className="contract-line-others">
          {others.map((c) => (
            <div key={c.productId}>
              <span className="small muted">Ou {c.name}</span>
              <form action={removeLineChoice}>
                <input type="hidden" name="contractId" value={contractId} />
                <input type="hidden" name="lineId" value={line.id} />
                <input type="hidden" name="productId" value={c.productId} />
                <button type="submit" className="icon-btn" title="Retirer de la ligne" aria-label={`Retirer ${c.name} de la ligne`}>
                  <Trash2 size={16} />
                </button>
              </form>
            </div>
          ))}
        </div>
      )}
      <button
        type="button"
        className="btn btn-small btn-ghost"
        aria-label={`Modifier ${line.choices[0].name}`}
        onClick={() => {
          setEditing(true);
          setOpen(false);
        }}
      >
        <Pencil size={14} /> Modifier
      </button>
      {children}
      {open ? (
        <form onSubmit={keepValues(action)} className="contract-line-or" aria-label={`Accepter aussi pour ${line.choices[0].name}`}>
          <input type="hidden" name="contractId" value={contractId} />
          <input type="hidden" name="lineId" value={line.id} />
          <div className="field">
            <label htmlFor={fieldId}>Ou</label>
            <div className="contract-choice-field">
              <ProductCombobox
                id={fieldId}
                name="productId"
                required
                placeholder="Choisir ou taper un nom…"
                products={withUnits(products)}
                value={productId}
                onChange={(id) => setProductId(id ?? null)}
              />
              <button className="btn btn-small" type="submit" disabled={pending}>
                Accepter
              </button>
            </div>
          </div>
          <Status state={state} />
        </form>
      ) : (
        line.choices.length < CONTRACT_LINE_CHOICES_MAX && (
          <button
            type="button"
            className="btn btn-small btn-ghost"
            aria-label={`Accepter aussi pour ${line.choices[0].name}`}
            onClick={() => {
              setOpen(true);
              setTimeout(() => focusCombobox(fieldId));
            }}
          >
            <Plus size={14} /> Accepter aussi
          </button>
        )
      )}
    </div>
  );
}

/**
 * A line of a contract changed in place: its own merchandise and the quantity
 * asked. Its own merchandise stays offered even if archived since, so that
 * only its quantity changes. Saved or cancelled, the line comes back.
 */
function LineEditForm({
  contractId,
  line,
  products,
  onDone,
}: {
  contractId: number;
  line: ContractLine;
  products: ContractProduct[];
  onDone: () => void;
}) {
  const [state, action, pending] = useActionState<ContractFormState, FormData>(async (prev, formData) => {
    const result = await editContractLine(prev, formData);
    if (result?.ok) onDone();
    return result;
  }, null);
  const [productId, setProductId] = useState<number | null>(line.productId);
  const [quantity, setQuantity] = useState(String(line.quantity));
  const own = line.choices[0];
  const choices = withUnits(products);
  if (!choices.some((c) => c.id === own.productId)) choices.unshift({ id: own.productId, name: `${own.name} (${own.unit})`, aliases: undefined });
  const product = products.find((p) => p.id === productId);
  const id = `l-${line.id}-edit`;
  return (
    <form onSubmit={keepValues(action)} className="contract-line-edit" aria-label={`Modifier ${own.name}`}>
      <input type="hidden" name="contractId" value={contractId} />
      <input type="hidden" name="lineId" value={line.id} />
      <div className="contract-line-edit-fields">
        <div className="field">
          <label htmlFor={`${id}-product`}>Marchandise</label>
          <ProductCombobox
            id={`${id}-product`}
            name="productId"
            required
            placeholder="Choisir ou taper un nom…"
            products={choices}
            value={productId}
            onChange={(picked) => setProductId(picked ?? null)}
          />
          {product && (
            <div className="contract-choice-figures">
              <ProductFigures product={product} quantity={wholeQuantity(quantity)} stockOnly={line.choices.length > 1} />
            </div>
          )}
        </div>
        <div className="field">
          <label htmlFor={`${id}-quantity`}>Quantité demandée</label>
          <input
            id={`${id}-quantity`}
            name="quantity"
            type="number"
            min={1}
            max={MAX_QUANTITY}
            step={1}
            required
            value={quantity}
            onChange={(ev) => setQuantity(ev.target.value)}
          />
        </div>
      </div>
      <div className="contract-line-edit-buttons">
        <button className="btn btn-small btn-primary" type="submit" disabled={pending}>
          Enregistrer
        </button>
        <button className="btn btn-small btn-ghost" type="button" onClick={onDone}>
          Annuler
        </button>
      </div>
      <Status state={state} />
    </form>
  );
}

export function DeleteContractButton({ id, name }: { id: number; name: string }) {
  return (
    <form action={deleteContract}>
      <input type="hidden" name="id" value={id} />
      <button
        className="btn btn-small minus"
        type="submit"
        onClick={(e) => {
          if (!window.confirm(`Supprimer le contrat ${name} ?`)) e.preventDefault();
        }}
      >
        Supprimer le contrat
      </button>
    </form>
  );
}

/**
 * One step of a contract after it is written (`step`: prendre, reposer, livrer, payer, annuler),
 * with the message saying why it was refused. `confirm` asks first.
 */
export function ContractStepButton({
  id,
  step,
  label,
  confirm,
  primary,
  ariaLabel,
}: {
  id: number;
  step: "prendre" | "reposer" | "livrer" | "payer" | "annuler";
  label: string;
  confirm?: string;
  primary?: boolean;
  ariaLabel?: string;
}) {
  const [state, action, pending] = useActionState<ContractFormState, FormData>(contractStep, null);
  return (
    <form
      onSubmit={(e) => {
        if (confirm && !window.confirm(confirm)) {
          e.preventDefault();
          return;
        }
        keepValues(action)(e);
      }}
    >
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="step" value={step} />
      <button className={`btn${primary ? " btn-primary" : ""}`} type="submit" disabled={pending} aria-label={ariaLabel}>
        {label}
      </button>
      <Status state={state} />
    </form>
  );
}
