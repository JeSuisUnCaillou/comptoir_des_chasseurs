import Link from "@/components/link";
import { PageHead } from "@/components/page-head";
import { StockTargetsForm } from "@/components/stock-target-forms";
import { requireMember } from "@/lib/auth/session";
import { shopPath } from "@/lib/paths";
import { activeProducts, archivedProducts } from "@/lib/products";
import { stockTargets } from "@/lib/stock-targets";

/** The gérants choose what the État des stocks of the Grand livre follows, and the stock wanted. */
export default async function ManageStockTargets() {
  const member = await requireMember(["gerant"]);
  const [targets, active, archived] = await Promise.all([
    stockTargets(member.shopId),
    activeProducts(member.shopId),
    archivedProducts(member.shopId),
  ]);
  // A merchandise archived since stays offered on its line.
  const followed = new Set(targets.flatMap((t) => t.choices.map((c) => c.productId)));
  return (
    <>
      <PageHead title="État des stocks">
        <Link href={shopPath(member.shop.slug)}>← Grand livre</Link>
      </PageHead>
      <section className="panel" style={{ maxWidth: 760 }}>
        <StockTargetsForm targets={targets} products={[...active, ...archived.filter((p) => followed.has(p.id))]} />
      </section>
    </>
  );
}
