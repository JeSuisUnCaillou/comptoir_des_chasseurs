"use client";

import Link from "next/link";
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronDown, Minus, PackagePlus, Pencil, Plus } from "lucide-react";
import { useActionState, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { recordMovement, type MoveState } from "@/app/[boutique]/inventaire/actions";
import { formatNumber, plural } from "@/lib/pricing";
import { matchesSearch } from "@/lib/product-search";
import type { CategoryChoice } from "@/components/category-select";
import { keepValues } from "@/components/keep-values";
import { NewStockProductForm } from "@/components/new-stock-product-form";
import type { GroupChoice } from "@/components/product-price-fields";

/** A merchandise's line: its stock, and its prices as the server wrote them. */
export type StockItem = {
  id: number;
  name: string;
  /** The game names tied to it, which the search finds it by too. */
  aliases: readonly string[];
  categoryId: number;
  categoryName: string;
  unit: string;
  stock: number;
  /** "2 septims", "1 septim / 4 unités"; null without a price. */
  buy: string | null;
  sell: string | null;
  /** The same prices brought to one unit, to sort lots of different sizes. */
  buyUnit: number | null;
  sellUnit: number | null;
  /** In the sheet: the privileged groups' buybacks, wholesale, the hides' transformation, the margin. */
  privileged: { groupId: number; name: string; price: string }[];
  bulk: string | null;
  transformation: string | null;
  margin: string | null;
  /** A gérant's link to its form in Gérer les marchandises. */
  edit: string | null;
};

function MoveForm({
  item,
  direction,
  onDone,
}: {
  item: StockItem;
  direction: "in" | "out";
  onDone: () => void;
}) {
  const id = useId();
  const [state, action, pending] = useActionState<MoveState, FormData>(recordMovement, null);
  useEffect(() => {
    if (state?.ok) onDone();
  }, [state, onDone]);

  return (
    <form onSubmit={keepValues(action)} className="move-form" aria-label={direction === "in" ? "Entrée en stock" : "Sortie de stock"}>
      <input type="hidden" name="productId" value={item.id} />
      <input type="hidden" name="direction" value={direction} />
      <label htmlFor={`${id}-q`} className="small muted">
        {direction === "in" ? "Quantité ajoutée" : "Quantité retirée"}
      </label>
      <input id={`${id}-q`} name="quantity" type="number" min={1} max={direction === "out" ? item.stock : undefined} required autoFocus />
      <label htmlFor={`${id}-r`} className="small muted">
        Motif
      </label>
      <input id={`${id}-r`} name="reason" required maxLength={200} placeholder="ex. transformation en cuir" />
      {state && !state.ok && (
        <p className="small minus" role="alert">
          {state.message}
        </p>
      )}
      <div className="move-actions">
        <button className="btn btn-small" type="submit" disabled={pending}>
          Valider
        </button>
        <button className="btn btn-small btn-ghost" type="button" onClick={onDone}>
          Annuler
        </button>
      </div>
    </form>
  );
}

/** One merchandise: a short line (name, stock, prices); its sheet unfolds under it. */
function StockLine({ item, open, onToggle }: { item: StockItem; open: boolean; onToggle: () => void }) {
  const sheetId = useId();
  const [moving, setMoving] = useState<"in" | "out" | null>(null);
  const close = useMemo(() => () => setMoving(null), []);
  return (
    <article className={open ? "stock-item open" : "stock-item"} data-testid={`stock-${item.name}`}>
      <div className="stock-row">
        <button type="button" className="stock-line" aria-expanded={open} aria-controls={sheetId} onClick={onToggle}>
          <strong className="stock-name">{item.name}</strong>
          <span className="stock-qty">
            <strong data-testid="stock-value">{formatNumber(item.stock)}</strong>{" "}
            <span className="small muted">{plural(item.unit, item.stock)}</span>
          </span>
          <span className="stock-price minus" data-label="Rachat">
            {item.buy ?? "—"}
          </span>
          <span className="stock-price plus" data-label="Vente">
            {item.sell ?? "—"}
          </span>
          <ChevronDown size={16} className="stock-chevron" aria-hidden />
        </button>
        {item.edit && (
          <Link className="icon-btn" href={item.edit} title={`Modifier ${item.name}`} aria-label={`Modifier ${item.name}`}>
            <Pencil size={16} />
          </Link>
        )}
      </div>
      {open && (
        <div className="stock-sheet" id={sheetId}>
          {(item.privileged.length > 0 || item.bulk || item.transformation || item.margin) && (
            <dl className="stock-facts">
              {item.privileged.map((g) => (
                <div key={g.groupId}>
                  <dt className="privileged">Rachat · {g.name}</dt>
                  <dd className="minus">{g.price}</dd>
                </div>
              ))}
              {item.bulk && (
                <div>
                  <dt>Gros</dt>
                  <dd>{item.bulk}</dd>
                </div>
              )}
              {item.transformation && (
                <div>
                  <dt>Transformation</dt>
                  <dd>{item.transformation}</dd>
                </div>
              )}
              {item.margin && (
                <div>
                  <dt>Bénéfice brut</dt>
                  <dd className="plus">{item.margin}</dd>
                </div>
              )}
            </dl>
          )}
          {moving ? (
            <MoveForm item={item} direction={moving} onDone={close} />
          ) : (
            <div className="move-actions">
              <button className="btn btn-small plus" type="button" onClick={() => setMoving("in")}>
                <Plus size={14} /> Entrée
              </button>
              <button className="btn btn-small minus" type="button" onClick={() => setMoving("out")} disabled={item.stock === 0}>
                <Minus size={14} /> Sortie
              </button>
            </div>
          )}
        </div>
      )}
    </article>
  );
}

type SortKey = "name" | "stock" | "buy" | "sell";
type Sort = { key: SortKey; dir: "asc" | "desc" };

const COLUMNS: { key: SortKey; label: string }[] = [
  { key: "name", label: "Marchandise" },
  { key: "stock", label: "Stock" },
  { key: "buy", label: "Rachat" },
  { key: "sell", label: "Vente" },
];

const collator = new Intl.Collator("fr", { sensitivity: "base", numeric: true });

function sortValue(item: StockItem, key: SortKey) {
  if (key === "name") return item.name;
  if (key === "stock") return item.stock;
  return key === "buy" ? item.buyUnit : item.sellUnit;
}

/** The items in the asked order, an empty price last both ways, ties in the server's order. */
function sorted(items: StockItem[], sort: Sort | null) {
  if (!sort) return items;
  const sign = sort.dir === "asc" ? 1 : -1;
  return items
    .map((item, index) => ({ item, index }))
    .sort((x, y) => {
      const a = sortValue(x.item, sort.key);
      const b = sortValue(y.item, sort.key);
      if (a == null || b == null) return a == null && b == null ? x.index - y.index : a == null ? 1 : -1;
      const order = typeof a === "string" ? collator.compare(a, b as string) : a - (b as number);
      return sign * order || x.index - y.index;
    })
    .map(({ item }) => item);
}

/**
 * The shop's merchandises by category, searched as one types. `canManage`: a
 * gérant, who can price a new merchandise. `notes`: a line under a category's
 * list (the blacksmith's price under the hides).
 */
export function StockBoard({
  items,
  categories,
  canManage,
  groups,
  notes = {},
}: {
  items: StockItem[];
  categories: CategoryChoice[];
  canManage: boolean;
  /** The shop's privileged groups, priced with a new merchandise. */
  groups: GroupChoice[];
  notes?: Record<number, string>;
}) {
  const id = useId();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<number | undefined>(undefined);
  const [sort, setSort] = useState<Sort | null>(null);
  // Sheets opened and closed by hand; a search that finds only one merchandise opens its sheet.
  const [opened, setOpened] = useState<ReadonlySet<number>>(new Set());
  const [closed, setClosed] = useState<ReadonlySet<number>>(new Set());
  // Name prefilled in the "Nouvelle marchandise" form; null while it is closed.
  const [creating, setCreating] = useState<string | null>(null);
  const closeCreate = useCallback(() => setCreating(null), []);
  // Shows the new merchandise once it exists.
  const created = useCallback((name: string) => {
    setCreating(null);
    setCategory(undefined);
    setQuery(name);
  }, []);
  const visible = items.filter(
    (i) => (category == null || i.categoryId === category) && matchesSearch(query, i.name, i.aliases),
  );
  const single = visible.length === 1 ? visible[0].id : null;
  const isOpen = (itemId: number) => opened.has(itemId) || (itemId === single && !closed.has(itemId));
  function toggle(itemId: number) {
    const open = isOpen(itemId);
    setOpened((s) => withOrWithout(s, itemId, !open));
    setClosed((s) => withOrWithout(s, itemId, open));
  }
  // The header clicked stays where it was on the screen while every list reorders around it.
  const anchor = useRef<{ el: HTMLElement; top: number } | null>(null);
  function sortBy(key: SortKey, el: HTMLElement) {
    anchor.current = { el, top: el.getBoundingClientRect().top };
    setSort((s) => ({ key, dir: s?.key === key && s.dir === "asc" ? "desc" : "asc" }));
  }
  useLayoutEffect(() => {
    const kept = anchor.current;
    anchor.current = null;
    if (kept?.el.isConnected) window.scrollBy(0, kept.el.getBoundingClientRect().top - kept.top);
  }, [sort]);
  const lists = categories
    .map((c) => ({ category: c, items: sorted(visible.filter((i) => i.categoryId === c.id), sort) }))
    .filter((list) => list.items.length > 0);

  return (
    <>
      <div className="panel-head">
        <h2 id="stock-titre">Stock et prix</h2>
        {creating == null && (
          <button className="btn btn-small" type="button" onClick={() => setCreating(visible.length === 0 ? query.trim() : "")}>
            <PackagePlus size={14} /> Nouvelle marchandise
          </button>
        )}
      </div>
      <div className="calc-inputs">
        <div className="field">
          <label htmlFor={`${id}-s`}>Rechercher une marchandise</label>
          <input id={`${id}-s`} type="search" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor={`${id}-c`}>Catégorie</label>
          <select
            id={`${id}-c`}
            value={category ?? ""}
            onChange={(e) => setCategory(e.target.value ? Number(e.target.value) : undefined)}
          >
            <option value="">Toutes</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
      </div>
      {creating != null && (
        <NewStockProductForm
          name={creating}
          category={category}
          categories={categories}
          canSetPrices={canManage}
          groups={groups}
          onCreated={created}
          onCancel={closeCreate}
        />
      )}
      <p className="small muted stock-count" data-testid="stock-count">
        {visible.length} marchandise{visible.length > 1 ? "s" : ""}
      </p>
      {visible.length === 0 ? (
        <p className="muted">
          Aucune marchandise ne correspond.
          {creating == null && query.trim() && " Tu peux la créer avec « Nouvelle marchandise »."}
        </p>
      ) : (
        lists.map(({ category: c, items: shown }) => (
          <section key={c.id} className={canManage ? "stock-list with-edit" : "stock-list"} aria-labelledby={`${id}-g${c.id}`}>
            <h3 id={`${id}-g${c.id}`}>{c.name}</h3>
            <div className="stock-head" role="group" aria-label={`Trier ${c.name}`}>
              {COLUMNS.map((col) => {
                const dir = sort?.key === col.key ? sort.dir : null;
                const Icon = dir === "asc" ? ArrowUp : dir === "desc" ? ArrowDown : ArrowUpDown;
                return (
                  <button
                    key={col.key}
                    type="button"
                    className={dir ? "sort-btn sorted" : "sort-btn"}
                    aria-pressed={dir != null}
                    onClick={(e) => sortBy(col.key, e.currentTarget)}
                  >
                    {col.label}
                    <Icon size={12} aria-hidden />
                  </button>
                );
              })}
            </div>
            {shown.map((item) => (
              <StockLine key={item.id} item={item} open={isOpen(item.id)} onToggle={() => toggle(item.id)} />
            ))}
            {notes[c.id] && <p className="small muted stock-note">{notes[c.id]}</p>}
          </section>
        ))
      )}
    </>
  );
}

function withOrWithout(set: ReadonlySet<number>, value: number, keep: boolean) {
  const next = new Set(set);
  if (keep) next.add(value);
  else next.delete(value);
  return next;
}
