import Link from "@/components/link";
import { notFound } from "next/navigation";
import { PageHead } from "@/components/page-head";
import { DeleteRecipeButton, RecipeForm } from "@/components/recipe-forms";
import { requireMember } from "@/lib/auth/session";
import { shopPath } from "@/lib/paths";
import { activeProducts } from "@/lib/products";
import { recipeOf } from "@/lib/recipes";

/** /<slug>/recettes/<id>: changes a recipe, or deletes it. Every member may. */
export default async function EditRecipe({ params }: { params: Promise<{ id: string }> }) {
  const member = await requireMember();
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const [recipe, products] = await Promise.all([recipeOf(member.shopId, id), activeProducts(member.shopId)]);
  if (!recipe) notFound();
  // An archived merchandise is not among the choices: its line starts empty, naming it.
  const pick = (lines: { productId: number; quantity: number; productName: string; archived: boolean }[]) =>
    lines.map(({ productId, quantity, productName, archived }) =>
      archived ? { productId: null, quantity, archived: productName } : { productId, quantity },
    );
  return (
    <>
      <PageHead title={recipe.name}>
        <Link href={shopPath(member.shop.slug, "/recettes")}>← Recettes</Link>
      </PageHead>
      <section className="panel" style={{ maxWidth: 760 }}>
        <RecipeForm
          recipe={{ id: recipe.id, inputs: pick(recipe.inputs), outputs: pick(recipe.outputs) }}
          products={products}
        />
      </section>
      <section className="panel" style={{ maxWidth: 760 }}>
        <DeleteRecipeButton id={recipe.id} name={recipe.name} />
      </section>
    </>
  );
}
