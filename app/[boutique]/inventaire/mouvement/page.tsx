import { ArrowLeft, ImageDown } from "lucide-react";
import Link from "@/components/link";
import { STOCK_IN } from "@/components/header-actions";
import { PageHead } from "@/components/page-head";
import { StockMovementForm } from "@/components/stock-movement-form";
import { requireMember } from "@/lib/auth/session";
import { shopPath } from "@/lib/paths";
import { activeProducts } from "@/lib/products";

/**
 * /<slug>/inventaire/mouvement: several merchandises in or out of stock at once, with no septims.
 * `?sens=entree` opens it on « Déposer du stock ».
 */
export default async function MouvementDeStock({ searchParams }: { searchParams: Promise<{ sens?: string }> }) {
  const member = await requireMember();
  const { sens } = await searchParams;
  const products = await activeProducts(member.shopId);

  return (
    <>
      <PageHead title="Mouvement de stock">
        Des marchandises entrent ou sortent du stock sans septims : arrivage, transformation, perte,
        correction…
      </PageHead>
      <p className="row-actions">
        <Link className="btn btn-small btn-ghost" href={shopPath(member.shop.slug, "/inventaire")}>
          <ArrowLeft size={14} /> Retour à l&apos;inventaire
        </Link>
        <Link className="btn btn-small btn-ghost" href={shopPath(member.shop.slug, "/inventaire/depot-captures")}>
          <ImageDown size={14} /> Déposer par captures
        </Link>
      </p>
      <section className="panel" style={{ maxWidth: 760 }} aria-label="Inscrire un mouvement de stock">
        <div className="eyebrow">Nouveau mouvement</div>
        <h2>Inscrire un mouvement de stock</h2>
        <StockMovementForm
          initialDirection={sens === STOCK_IN ? "in" : ""}
          products={products.map(({ id, name, aliases, categoryId, categoryName, categoryPosition, unit, stock }) => ({ id, name, aliases, categoryId, categoryName, categoryPosition, unit, stock }))}
        />
      </section>
    </>
  );
}
