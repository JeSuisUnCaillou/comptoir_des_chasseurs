import Link from "@/components/link";
import { notFound } from "next/navigation";
import { PageHead } from "@/components/page-head";
import { ProductForm } from "@/components/product-form";
import { requireMember } from "@/lib/auth/session";
import { shopPath } from "@/lib/paths";
import { privilegedGroups } from "@/lib/privileged-groups";
import { aliasesOf, productOf } from "@/lib/products";
import { shopCategories } from "@/lib/categories";

export default async function EditProduct({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ depuis?: string | string[] }>;
}) {
  const member = await requireMember(["gerant"]);
  const at = (path: string) => shopPath(member.shop.slug, path);
  // Opened from the Marchandises page or from the merchandise's own page: going back and saving lead there.
  const depuis = (await searchParams).depuis;
  const from = depuis === "inventaire" || depuis === "fiche" ? depuis : undefined;
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const [product, aliases, groups, categories] = await Promise.all([
    productOf(member.shopId, id),
    aliasesOf(member.shopId, id),
    privilegedGroups(member.shopId),
    shopCategories(member.shopId),
  ]);
  if (!product) notFound();

  return (
    <>
      <PageHead title={product.name}>
        {from === "fiche" ? (
          <Link href={at(`/inventaire/${id}`)}>← {product.name}</Link>
        ) : from === "inventaire" ? (
          <Link href={at("/inventaire")}>← Marchandises</Link>
        ) : (
          <Link href={at("/marchandises")}>← Gérer les marchandises</Link>
        )}
      </PageHead>
      <section className="panel" style={{ maxWidth: 760 }}>
        <ProductForm
          product={product}
          aliases={aliases}
          groups={groups.map(({ id, name }) => ({ id, name }))}
          categories={categories}
          from={from}
        />
      </section>
    </>
  );
}
