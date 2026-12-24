import Link from "@/components/link";
import { ContractForm } from "@/components/contract-forms";
import { PageHead } from "@/components/page-head";
import { requireMember } from "@/lib/auth/session";
import { contractDraft } from "@/lib/contracts";
import { shopPath } from "@/lib/paths";
import { activeProducts } from "@/lib/products";

/** A new contract; `?depuis=<id>` fills it in like that contract of the shop (« Dupliquer » on a paid one). */
export default async function NewContract({ searchParams }: { searchParams: Promise<{ depuis?: string | string[] }> }) {
  const member = await requireMember();
  const from = Number((await searchParams).depuis);
  const products = await activeProducts(member.shopId);
  const draft =
    Number.isInteger(from) && from > 0
      ? await contractDraft(member.shopId, from, new Set(products.map((p) => p.id)))
      : undefined;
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
