import { Archive, ArrowLeftRight, ScanText } from "lucide-react";
import Link from "next/link";
import { LiveSearch } from "@/components/live-search";
import { ManageProductsLink } from "@/components/manage-products-link";
import { MemberDateFilters } from "@/components/member-date-filters";
import { PageHead } from "@/components/page-head";
import { StockBoard } from "@/components/stock-board";
import { requireMember } from "@/lib/auth/session";
import { shopPath } from "@/lib/paths";
import { isGerant } from "@/lib/policies";
import { MovementTable } from "@/components/movement-table";
import { byCategoryOrder } from "@/lib/category-order";
import { batchMargin, formatNumber, margin, plural, rate, referenceQuantity, septims, unitPrice } from "@/lib/pricing";
import { Pagination } from "@/components/pagination";
import { PAGE_SIZE, offsetOf, pageParam, param, searchParam } from "@/lib/pagination";
import { privilegedGroups } from "@/lib/privileged-groups";
import { activeProducts, type CategorizedProduct } from "@/lib/products";
import { movementCount, recentMovements, type MovementFilter } from "@/lib/stock";
import { shopCategories } from "@/lib/categories";
import { dayRange } from "@/lib/dates";
import { memberNames } from "@/lib/members";
import { tillTotals } from "@/lib/register";
import { blacksmithLeatherPrice } from "@/lib/settings";
import type { StockItem } from "@/components/stock-board";

type Search = Record<"q" | "employe" | "sens" | "du" | "au" | "page" | "inscrit", string | string[] | undefined>;


/** What the "Mouvement" filter offers, and the direction each keeps. */
const DIRECTIONS = { entree: "in", sortie: "out" } as const satisfies Record<string, MovementFilter["direction"]>;

function asDirection(value: string | undefined) {
  return value && Object.hasOwn(DIRECTIONS, value) ? (value as keyof typeof DIRECTIONS) : undefined;
}

// Leather first, then each category in its order; the database already sorts
// by name and Array.prototype.sort is stable, so names stay in order inside
// each group.
const stockOrder = (a: CategorizedProduct, b: CategorizedProduct) =>
  Number(b.leather) - Number(a.leather) || byCategoryOrder(a, b);

/** A price as a line shows it: per unit when it is for one. */
function shortPrice(price: number | null, qty: number) {
  if (price == null) return null;
  return qty === 1 ? septims(price) : rate(price, qty);
}

/** A merchandise's line and sheet: its stock and its prices, written once here for the browser. */
function stockItem(p: CategorizedProduct, blacksmith: number, edit: string | null): StockItem {
  const ref = referenceQuantity(p);
  const gross = p.hides ? batchMargin(p, blacksmith) : margin(p, ref);
  return {
    id: p.id,
    name: p.name,
    aliases: p.aliases,
    categoryId: p.categoryId,
    categoryName: p.categoryName,
    unit: p.unit,
    stock: p.stock,
    buy: shortPrice(p.buyPrice, p.buyQty),
    sell: shortPrice(p.sellPrice, p.sellQty),
    buyUnit: unitPrice(p.buyPrice, p.buyQty),
    sellUnit: unitPrice(p.sellPrice, p.sellQty),
    privileged: p.privileged.map((g) => ({ groupId: g.groupId, name: g.name, price: shortPrice(g.price, p.buyQty)! })),
    bulk: p.bulkMin != null && p.bulkPrice != null ? `Dès ${formatNumber(p.bulkMin)} : ${rate(p.bulkPrice, p.bulkQty)}` : null,
    transformation:
      p.hides && p.hidesPerBatch && p.leatherPerBatch
        ? `${p.hidesPerBatch} ${plural("peau", p.hidesPerBatch)} → ${p.leatherPerBatch} ${plural("cuir", p.leatherPerBatch)}`
        : null,
    margin:
      gross == null
        ? null
        : p.hides
          ? `${septims(gross, { signed: true })} par lot`
          : `${septims(gross, { signed: true })} pour ${formatNumber(ref)} unité${ref > 1 ? "s" : ""}`,
    edit: edit && shopPath(edit, `/marchandises/${p.id}?depuis=inventaire`),
  };
}

export default async function Inventaire({ searchParams }: { searchParams: Promise<Search> }) {
  const member = await requireMember();
  const at = (path: string) => shopPath(member.shop.slug, path);
  const PATH = at("/inventaire");
  const search = await searchParams;
  const page = pageParam(search.page);
  const q = searchParam(search.q) || undefined;
  const sens = asDirection(param(search.sens));
  const { du, au, from, to } = dayRange(param(search.du), param(search.au));
  const authors = await memberNames(member.shopId);
  const author = authors.find((a) => String(a.id) === param(search.employe));
  const employe = author && String(author.id);
  const filters = { q, employe, sens, du, au };
  const filter: MovementFilter = {
    q,
    memberId: author?.id,
    direction: sens && DIRECTIONS[sens],
    from,
    to,
  };
  const filtered = Boolean(q || employe || sens || du || au);
  // This very page, to come back to after editing a movement.
  const query = new URLSearchParams(
    Object.entries({ ...filters, page: page > 1 ? String(page) : undefined }).filter(
      (entry): entry is [string, string] => Boolean(entry[1]),
    ),
  ).toString();
  const back = `${PATH}${query ? `?${query}` : ""}`;
  const [products, movements, total, till, groups, categories, blacksmith] = await Promise.all([
    activeProducts(member.shopId),
    recentMovements(member.shopId, filter, { limit: PAGE_SIZE, offset: offsetOf(page) }),
    movementCount(member.shopId, filter),
    tillTotals(member.shopId),
    privilegedGroups(member.shopId),
    shopCategories(member.shopId),
    blacksmithLeatherPrice(member.shopId),
  ]);
  const edit = isGerant(member) ? member.shop.slug : null;
  // Hides and leather are counted apart in a shop that has them; other goods are only numbered.
  const sum = (of: CategorizedProduct[]) => of.reduce((total, p) => total + p.stock, 0);
  const hides = products.filter((p) => p.hides);
  const leather = products.filter((p) => p.leather);
  const hasHides = categories.some((c) => c.hides);
  const others = products.filter((p) => !p.hides && !p.leather).length;

  // Coming back from the Mouvement de stock form: confirm the movements just written, in the order they were typed.
  const writtenIds = (param(search.inscrit) ?? "").split(",").map(Number);
  const written = writtenIds.flatMap((id) => movements.filter((m) => m.id === id));

  return (
    <>
      <div className="panel-head">
        <PageHead title="Marchandises" />
        {isGerant(member) && <ManageProductsLink shop={member.shop.slug} />}
      </div>
      {written.length > 0 && (
        <p className="notice" role="status">
          Mouvement de stock inscrit :{" "}
          {written.map((m) => `${m.delta > 0 ? "+" : "−"}${formatNumber(Math.abs(m.delta))} ${m.product}`).join(", ")}
          .
        </p>
      )}
      <section className="panel" aria-labelledby="reserves-titre">
        <div className="panel-head">
          <h2 id="reserves-titre">
            <Archive size={18} style={{ verticalAlign: "-2px" }} /> Réserves
          </h2>
          <div className="move-actions">
            {/* A manager counts the chest first: the count is the main button, on the right; the movement is the side door. */}
            <Link className={isGerant(member) ? "btn" : "btn btn-primary"} href={at("/inventaire/mouvement")}>
              <ArrowLeftRight size={16} /> Mouvement de stock
            </Link>
            {isGerant(member) && (
              <Link className="btn btn-primary" href={at("/inventaire/regularisation")}>
                <ScanText size={16} /> Régulariser le stock
              </Link>
            )}
          </div>
        </div>
        <div className="stats">
          <div className="stat stat-accent-gold" data-testid="caisse-inventaire">
            <div className="stat-label">Septims en caisse</div>
            <div className={`stat-value ${till.balance < 0 ? "minus" : ""}`}>{septims(till.balance)}</div>
          </div>
          {hasHides && (
            <div className="stat">
              <div className="stat-label">Peaux en réserve</div>
              <div className="stat-value" data-testid="total-peaux">
                {formatNumber(sum(hides))}
              </div>
            </div>
          )}
          {leather.length > 0 && (
            <div className="stat">
              <div className="stat-label">Cuirs en réserve</div>
              <div className="stat-value" data-testid="total-cuirs">
                {formatNumber(sum(leather))}
              </div>
            </div>
          )}
          <div className="stat">
            <div className="stat-label">{hasHides || leather.length > 0 ? "Autres marchandises" : "Marchandises"}</div>
            <div className="stat-value">{formatNumber(others)}</div>
          </div>
        </div>
      </section>

      <section className="panel" aria-labelledby="stock-titre">
        <div className="panel-head">
          <h2 id="stock-titre">Stock et prix</h2>
          <span className="small muted">{products.length} marchandise{products.length > 1 ? "s" : ""}</span>
        </div>
        <StockBoard
          canManage={isGerant(member)}
          groups={groups.map(({ id, name }) => ({ id, name }))}
          categories={categories}
          notes={Object.fromEntries(
            categories.filter((c) => c.hides).map((c) => [c.id, `Bénéfice avec le rachat du cuir par le forgeron : ${septims(blacksmith)}.`]),
          )}
          items={[...products].sort(stockOrder).map((p) => stockItem(p, blacksmith, edit))}
        />
      </section>

      <section className="panel" aria-labelledby="historique-titre">
        <div className="panel-head">
          <h2 id="historique-titre">Historique des mouvements</h2>
          <span className="small muted" data-testid="historique-total">
            {total} mouvement(s)
          </span>
        </div>
        <p className="muted">Les entrées et sorties, des plus récentes aux plus anciennes, avec leur auteur et leur motif.</p>
        <LiveSearch />
        <MemberDateFilters path={PATH} label="Filtrer l'historique" filters={filters} members={authors} employe={employe} du={du} au={au}>
          {q && <input type="hidden" name="q" value={q} />}
          <label className="small muted" htmlFor="h-sens">
            Mouvement
          </label>
          <select id="h-sens" name="sens" defaultValue={sens ?? ""}>
            <option value="">Tous</option>
            <option value="entree">Entrées</option>
            <option value="sortie">Sorties</option>
          </select>
        </MemberDateFilters>
        <MovementTable
          movements={movements}
          member={member}
          shopSlug={member.shop.slug}
          back={back}
          highlight={written.map((m) => m.id)}
          empty={filtered ? "Aucun mouvement ne correspond." : "Aucun mouvement pour l'instant."}
        />
        <Pagination page={page} total={total} path={PATH} params={filters} label="Pages de l'historique" />
      </section>
    </>
  );
}
