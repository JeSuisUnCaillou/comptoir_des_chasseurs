import Link from "next/link";
import { ContractForm, type ContractDraft } from "@/components/contract-forms";
import { PageHead } from "@/components/page-head";
import { requireMember } from "@/lib/auth/session";
import { contractOf } from "@/lib/contracts";
import { shopPath } from "@/lib/paths";
import { activeProducts } from "@/lib/products";

/**
 * A new contract; `?depuis=<id>` fills it in with that contract of the shop
 * (« Dupliquer » on a paid one), but for its merchandises archived since.
 */
export default async function NewContract({ searchParams }: { searchParams: Promise<{ depuis?: string | string[] }> }) {
  const member = await requireMember();
  const from = Number((await searchParams).depuis);
  const [products, source] = await Promise.all([
    activeProducts(member.shopId),
    Number.isInteger(from) && from > 0 ? contractOf(member.shopId, from) : undefined,
  ]);
  const active = new Set(products.map((p) => p.id));
  const draft: ContractDraft | undefined = source && {
    name: source.name,
    client: source.client,
    dueOn: source.dueOn,
    price: source.price,
    deliverableByAll: source.deliverableByAll,
    lines: source.lines.filter((l) => active.has(l.productId)).map((l) => ({ productId: l.productId, quantity: l.quantity })),
  };
  return (
    <>
      <PageHead title="Nouveau contrat">
        <Link href={shopPath(member.shop.slug, "/contrats")}>← Contrats</Link>
      </PageHead>
      <section className="panel" style={{ maxWidth: 760 }}>
        <ContractForm products={products} draft={draft} />
      </section>
    </>
  );
}
