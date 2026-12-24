import { ArrowLeft, ArrowLeftRight } from "lucide-react";
import { STOCK_IN } from "@/components/header-actions";
import Link from "@/components/link";
import { GamePickForm } from "@/components/game-pick-form";
import { PageHead } from "@/components/page-head";
import { requireMember } from "@/lib/auth/session";
import { shopPath } from "@/lib/paths";
import { activeProducts } from "@/lib/products";
import { shopCategories } from "@/lib/categories";
import { depositSkips } from "@/lib/stock-count";

/** /<slug>/inventaire/depot-captures (Déposer par captures): a member puts items of their own inventory into the chest, picked from screenshots. */
export default async function DeposerParCaptures() {
  const member = await requireMember();
  const [products, categories, skipped] = await Promise.all([
    activeProducts(member.shopId),
    shopCategories(member.shopId),
    depositSkips(member),
  ]);

  return (
    <>
      <PageHead title="Déposer par captures">
        Donne quelques captures de ton inventaire, décoche ce que tu gardes : le reste du stock ne bouge pas.
      </PageHead>
      <p className="row-actions">
        <Link className="btn btn-small btn-ghost" href={shopPath(member.shop.slug, "/inventaire")}>
          <ArrowLeft size={14} /> Retour à l&apos;inventaire
        </Link>
        <Link className="btn btn-small btn-ghost" href={shopPath(member.shop.slug, `/inventaire/mouvement?sens=${STOCK_IN}`)}>
          <ArrowLeftRight size={14} /> Mouvement de stock
        </Link>
      </p>
      <section className="panel" aria-label="Déposer depuis ton inventaire">
        <div className="eyebrow">Dépôt</div>
        <h2>Déposer depuis ton inventaire</h2>
        <GamePickForm
          products={products.map(({ id, name, aliases, stock, categoryId, categoryName, categoryPosition }) => ({ id, name, aliases, stock, categoryId, categoryName, categoryPosition }))}
          aliases={products.flatMap((p) => p.aliases.map((name) => ({ name, productId: p.id })))}
          categories={categories.map(({ id, name }) => ({ id, name }))}
          skipped={skipped}
        />
      </section>
    </>
  );
}
