"use client";

import { Check, ChevronRight, ImageUp, RotateCcw } from "lucide-react";
import { useActionState, useEffect, useState } from "react";
import { recordPickedDeposit, type MoveState } from "@/app/[boutique]/inventaire/actions";
import { LineStrip, readItems } from "@/components/game-count-reading";
import { ProductCombobox, choicesByCategory } from "@/components/product-combobox";
import { NEW_PRODUCT, proposeProducts, type ReadItem } from "@/lib/game-count";
import { formatNumber } from "@/lib/pricing";
import { matchesSearch } from "@/lib/product-search";
import type { CategorizedProduct } from "@/lib/products";

export type PickProduct = Pick<CategorizedProduct, "id" | "name" | "aliases" | "stock" | "categoryId" | "categoryName" | "categoryPosition">;

/** The choices that are not a merchandise of the shop: leave the item out, or create its merchandise. */
const EXTRAS = [
  { id: "", name: "Ignorer" },
  { id: NEW_PRODUCT, name: "Nouvelle marchandise" },
];

/**
 * An item read on the member's inventory: the merchandise it is ("" when
 * none, NEW_PRODUCT to create it as `newName` in `categoryId`), how many go
 * to the chest, and whether it does (`picked`).
 * `recognized`: the app found its merchandise, or proposed the closest name
 * (`guessed`, until the member picks it or changes it); it stays in its part
 * of the list while the member changes it. `doubtful`: the OCR was not sure
 * of a count. `n`: its place in the reading.
 */
type Row = ReadItem & {
  n: number;
  productId: string;
  quantity: string;
  picked: boolean;
  recognized: boolean;
  guessed: boolean;
  doubtful: boolean;
  newName: string;
  categoryId: string;
};

/**
 * Puts items of the member's own inventory into the chest: reads screenshots
 * of it, lets the member tick the items that go and how many, and writes
 * them in as stock entries. Nothing else of the stock changes.
 */
export function GamePickForm({
  products,
  aliases,
  categories,
  skipped,
}: {
  products: PickProduct[];
  aliases: { name: string; productId: number }[];
  categories: { id: number; name: string }[];
  /** The merchandises the member left unticked last time. */
  skipped: number[];
}) {
  const [state, action, pending] = useActionState<MoveState, FormData>(recordPickedDeposit, null);
  const [reading, setReading] = useState<{ done: number; of: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [shown, setShown] = useState<Set<number>>(new Set());
  const [query, setQuery] = useState("");
  // A new file field after « Recommencer », so the same screenshots can be read again.
  const [fieldKey, setFieldKey] = useState(0);
  // Screenshots picked before the page is ready would be lost: the field waits for it.
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);

  async function read(list: FileList | null) {
    if (!list || list.length === 0) return;
    setError(null);
    setRows(null);
    setWarnings([]);
    setShown(new Set());
    setQuery("");
    try {
      const { files, items, warnings } = await readItems(list, (done, of) => setReading({ done, of }));
      setFiles(files);
      setWarnings(warnings);
      if (items.length === 0) {
        setError("Aucun objet lu sur ces captures. Prends-les en plein écran, sur la liste de ton inventaire.");
        return;
      }
      const proposed = proposeProducts(items, products, aliases);
      setRows(
        items.map((item, n) => {
          const { product, guess } = proposed[n];
          return {
            ...item,
            n,
            productId: String(product?.id ?? guess?.id ?? ""),
            quantity: String(item.total),
            // Every merchandise found is ticked, but those the member left unticked last time.
            picked: Boolean(product ?? guess) && !skipped.includes((product ?? guess)!.id),
            recognized: Boolean(product ?? guess),
            guessed: Boolean(guess),
            doubtful: item.lines.some((l) => l.doubtful),
            newName: item.name,
            categoryId: String(categories[0]?.id ?? ""),
          };
        }),
      );
    } catch {
      setError("La lecture des captures a échoué. Recharge la page et réessaie.");
    } finally {
      setReading(null);
    }
  }

  function update(n: number, change: Partial<Row>) {
    setRows((all) => all && all.map((r) => (r.n === n ? { ...r, ...change } : r)));
  }

  function toggleLines(row: Row) {
    setShown((all) => {
      const next = new Set(all);
      if (next.has(row.n)) next.delete(row.n);
      else next.add(row.n);
      return next;
    });
    if (row.doubtful) update(row.n, { doubtful: false });
  }

  const all = rows ?? [];
  const choices = choicesByCategory(products);
  const productOf = (row: Row) => products.find((p) => String(p.id) === row.productId);
  const picked = all.filter((r) => r.picked && r.productId);
  // Merchandises of the shop left unticked: remembered for the member's next deposit.
  const skippedNow = all.filter((r) => !r.picked && r.productId && r.productId !== NEW_PRODUCT);
  // The search finds an item by what was read or by its merchandise.
  const visible = (row: Row) => {
    const product = productOf(row);
    return matchesSearch(query, row.name) || Boolean(product && matchesSearch(query, product.name, product.aliases));
  };

  /** One item on one row: ticked or not, what was read, its merchandise, its stock and how many go. */
  function itemLine(row: Row) {
    const product = productOf(row);
    const creating = row.productId === NEW_PRODUCT;
    const open = shown.has(row.n);
    return (
      <fieldset key={row.n} className="pick-line" aria-label={row.name} hidden={!visible(row)}>
        <input
          type="checkbox"
          aria-label={`Déposer ${row.name}`}
          checked={row.picked && Boolean(row.productId)}
          disabled={!row.productId}
          onChange={(ev) => update(row.n, { picked: ev.target.checked, guessed: false })}
        />
        <button
          type="button"
          className="count-read"
          aria-expanded={open}
          aria-controls={`lines-${row.n}`}
          title="Voir les lignes lues sur les captures"
          onClick={() => toggleLines(row)}
        >
          <ChevronRight size={14} className="count-chevron" aria-hidden />
          <span>
            <strong>{row.name}</strong>{" "}
            <span className="small muted nowrap">{row.lines.map((l) => formatNumber(l.count)).join(" + ")}</span>
          </span>
        </button>
        <div className="count-product">
          <label className="sr-only" htmlFor={`p-${row.n}`}>
            Marchandise
          </label>
          <ProductCombobox
            id={`p-${row.n}`}
            products={choices}
            extras={categories.length > 0 ? EXTRAS : EXTRAS.slice(0, 1)}
            value={row.productId}
            onChange={(productId) => update(row.n, { productId, guessed: false, picked: productId !== "" })}
          />
          {row.guessed && row.productId && <span className="pick-guess">Nom approchant</span>}
        </div>
        <span className="count-stock" data-testid="stock">
          {product ? formatNumber(product.stock) : creating ? "0" : ""}
        </span>
        <input
          aria-label="Quantité"
          type="number"
          min={1}
          step={1}
          className={row.doubtful ? "doubtful" : undefined}
          title={row.doubtful ? "Nombre peut-être mal lu : vérifie sur la capture" : undefined}
          value={row.quantity}
          onChange={(ev) => update(row.n, { quantity: ev.target.value, doubtful: false, picked: Boolean(row.productId) })}
        />
        {creating && (
          <div className="count-new pick-new">
            <label>
              Nom
              <input maxLength={100} value={row.newName} onChange={(ev) => update(row.n, { newName: ev.target.value })} />
            </label>
            <label>
              Catégorie
              <select value={row.categoryId} onChange={(ev) => update(row.n, { categoryId: ev.target.value })}>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
        )}
        {open && (
          <div className="count-strips" id={`lines-${row.n}`}>
            {row.lines.map((line, i) => (
              <LineStrip key={i} file={files[line.page!]} line={line} />
            ))}
          </div>
        )}
      </fieldset>
    );
  }

  const head = (
    <div className="pick-head small muted" aria-hidden="true">
      <span />
      <span>Lu dans le jeu</span>
      <span>Marchandise</span>
      <span className="count-num">En stock</span>
      <span>À déposer</span>
    </div>
  );

  const known = all.filter((r) => r.recognized);
  const others = all.filter((r) => !r.recognized);

  return (
    <>
      <div className="field">
        <label htmlFor="p-screenshots">Captures de ton inventaire</label>
        <input
          key={fieldKey}
          id="p-screenshots"
          type="file"
          accept="image/*"
          multiple
          disabled={!ready || reading != null || pending}
          onChange={(ev) => read(ev.target.files)}
        />
        <div className="small muted capture-steps">
          <p>Comment prendre les captures :</p>
          <ol>
            <li>Ouvre le coffre de la boutique, passe sur ton inventaire, la liste triée par nom, et fais une capture.</li>
            <li>Fais défiler la liste en gardant au moins 1 ligne de la capture d&apos;avant, puis refais une capture.</li>
            <li>Arrête-toi quand tu as vu ce que tu déposes, et donne toutes les captures ici d&apos;un coup.</li>
          </ol>
        </div>
      </div>
      {reading && (
        <p className="notice" role="status">
          Lecture des captures… {reading.done} / {reading.of}
        </p>
      )}
      {error && (
        <p className="notice error" role="alert">
          {error}
        </p>
      )}
      {warnings.length > 0 && (
        <div className="notice warning" role="status" aria-label="À propos des captures">
          <strong>À propos des captures</strong>
          <ul>
            {warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </div>
      )}
      {rows && (
        <form action={action} className="pick-form" aria-label="Choisir ce qui va au coffre">
          <div className="field">
            <label htmlFor="p-search">Chercher un objet</label>
            <input id="p-search" type="search" value={query} onChange={(ev) => setQuery(ev.target.value)} />
          </div>
          {known.length > 0 && (
            <section className="pick-section" aria-label="Marchandises de la boutique">
              <h3>Marchandises de la boutique ({known.length})</h3>
              {head}
              <div className="count-lines">{known.map((row) => itemLine(row))}</div>
            </section>
          )}
          {others.length > 0 && (
            <details className="pick-section pick-others" open={known.length === 0 || undefined}>
              <summary>
                <h3>Autres objets ({others.length})</h3>
              </summary>
              {head}
              <div className="count-lines">{others.map((row) => itemLine(row))}</div>
            </details>
          )}
          {/* Only the ticked items are sent. */}
          {picked.map((row) => (
            <span key={row.n} hidden>
              <input type="hidden" name="productId" value={row.productId} />
              <input type="hidden" name="quantity" value={row.quantity} />
              <input type="hidden" name="readName" value={row.name} />
              <input type="hidden" name="newName" value={row.productId === NEW_PRODUCT ? row.newName : ""} />
              <input type="hidden" name="categoryId" value={row.productId === NEW_PRODUCT ? row.categoryId : ""} />
            </span>
          ))}
          {skippedNow.map((row) => (
            <input key={row.n} type="hidden" name="skipped" value={row.productId} />
          ))}
          <div className="field">
            <label htmlFor="p-reason">Motif</label>
            <input id="p-reason" name="reason" required maxLength={200} defaultValue="Dépôt de mon inventaire" />
          </div>
          {state && !state.ok && (
            <p className="notice error" role="alert">
              {state.message}
            </p>
          )}
          <div className="move-actions">
            <button className="btn btn-primary" type="submit" disabled={pending || picked.length === 0}>
              <Check size={16} /> Déposer {picked.length > 0 ? `${picked.length} objet${picked.length > 1 ? "s" : ""}` : ""}
            </button>
            <button
              className="btn btn-ghost"
              type="button"
              onClick={() => {
                setRows(null);
                setWarnings([]);
                setFieldKey((k) => k + 1);
              }}
              disabled={pending}
            >
              <RotateCcw size={16} /> Recommencer
            </button>
          </div>
        </form>
      )}
      {!rows && !reading && (
        <p className="small muted">
          <ImageUp size={14} style={{ verticalAlign: "-2px" }} /> La lecture se fait dans ton navigateur : les captures ne
          quittent pas ton ordinateur.
        </p>
      )}
    </>
  );
}
