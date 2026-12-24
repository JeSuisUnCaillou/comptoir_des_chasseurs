import Link from "@/components/link";
import { PageHead } from "@/components/page-head";
import { RecipeForm } from "@/components/recipe-forms";
import { requireMember } from "@/lib/auth/session";
import { shopPath } from "@/lib/paths";
import { activeProducts } from "@/lib/products";

export default async function NewRecipe() {
  const member = await requireMember();
  const products = await activeProducts(member.shopId);
  return (
    <>
      <PageHead title="Nouvelle recette">
        <Link href={shopPath(member.shop.slug, "/recettes")}>← Recettes</Link>
      </PageHead>
      <section className="panel" style={{ maxWidth: 760 }}>
        <RecipeForm products={products} />
      </section>
    </>
  );
}
