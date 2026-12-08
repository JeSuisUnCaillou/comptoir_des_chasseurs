import { Pencil } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { MovementTable } from "@/components/movement-table";
import { PageHead } from "@/components/page-head";
import { Pagination } from "@/components/pagination";
import { StockFacts } from "@/components/stock-facts";
import { stockItem } from "@/components/stock-item";
import { requireMember } from "@/lib/auth/session";
import { PAGE_SIZE, offsetOf, pageParam } from "@/lib/pagination";
import { shopPath } from "@/lib/paths";
import { isGerant } from "@/lib/policies";
import { formatNumber, plural, septims } from "@/lib/pricing";
import { productSheet } from "@/lib/products";
import { productTotals } from "@/lib/register";
import { blacksmithLeatherPrice } from "@/lib/settings";
import { movementCount, recentMovements } from "@/lib/stock";

/** Units and septims of what was bought or sold: "12 peaux · 48 septims". */
function traded(total: { quantity: number; amount: number }, unit: string) {
  return total.quantity === 0 ? "—" : `${formatNumber(total.quantity)} ${plural(unit, total.quantity)} · ${septims(total.amount)}`;
}

/** One merchandise: what it is and costs, what the shop traded of it, and every movement of its stock. */
export default async function ProductPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ page?: string | string[] }>;
}) {
  const member = await requireMember();
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const page = pageParam((await searchParams).page);
  const filter = { productId: id };
  const [product, movements, total, totals, blacksmith] = await Promise.all([
    productSheet(member.shopId, id),
    recentMovements(member.shopId, filter, { limit: PAGE_SIZE, offset: offsetOf(page) }),
    movementCount(member.shopId, filter),
    productTotals(member.shopId, id),
    blacksmithLeatherPrice(member.shopId),
  ]);
  if (!product) notFound();
  const path = shopPath(member.shop.slug, `/inventaire/${id}`);
  const item = stockItem(product, blacksmith, member.shop.slug, false);

  return (
    <>
      <PageHead eyebrow={product.categoryName} title={product.name}>
        <Link href={shopPath(member.shop.slug, "/inventaire")}>← Marchandises</Link>
      </PageHead>

      <section className="panel" aria-labelledby="caracteristiques">
        <div className="panel-head">
          <h2 id="caracteristiques">
            Caractéristiques {product.archived && <span className="badge">Archivée</span>}
          </h2>
          {isGerant(member) && (
            <Link className="btn" href={shopPath(member.shop.slug, `/marchandises/${id}?depuis=fiche`)}>
              <Pencil size={16} /> Modifier
            </Link>
          )}
        </div>
        <div className="stats">
          <div className="stat stat-accent-gold">
            <div className="stat-label">Stock</div>
            <div className="stat-value" data-testid="fiche-stock">
              {formatNumber(product.stock)} <span className="small muted">{plural(product.unit, product.stock)}</span>
              {product.stock === 0 && <span className="badge badge-red">Rupture</span>}
            </div>
          </div>
          <div className="stat">
            <div className="stat-label">Rachat</div>
            <div className="stat-value minus">{item.buy ?? "—"}</div>
          </div>
          <div className="stat">
            <div className="stat-label">Vente</div>
            <div className="stat-value plus">{item.sell ?? "—"}</div>
          </div>
        </div>
        <StockFacts item={item}>
          <div>
            <dt>Acheté</dt>
            <dd data-testid="fiche-achete">{traded(totals.bought, product.unit)}</dd>
          </div>
          <div>
            <dt>Vendu</dt>
            <dd data-testid="fiche-vendu">{traded(totals.sold, product.unit)}</dd>
          </div>
        </StockFacts>
      </section>

      <section className="panel" aria-labelledby="historique-titre">
        <div className="panel-head">
          <h2 id="historique-titre">Historique</h2>
          <span className="small muted">
            {total} mouvement{total > 1 ? "s" : ""}
          </span>
        </div>
        <MovementTable
          movements={movements}
          member={member}
          shopSlug={member.shop.slug}
          back={page > 1 ? `${path}?page=${page}` : path}
          single
          empty="Aucun mouvement pour l'instant."
        />
        <Pagination page={page} total={total} path={path} label="Pages de l'historique" noun="mouvement" />
      </section>
    </>
  );
}
