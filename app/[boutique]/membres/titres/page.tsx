import Link from "@/components/link";
import { PageHead } from "@/components/page-head";
import { TitleManager } from "@/components/title-manager";
import { requireMember } from "@/lib/auth/session";
import { TITLE_NAME_MAX, shopTitles } from "@/lib/member-titles";
import { shopPath } from "@/lib/paths";

/** The ranks a gérant names and gives to the shop's members ("Flèche d'argent"), highest first. */
export default async function GererLesTitres() {
  const me = await requireMember(["gerant"]);
  const titles = await shopTitles(me.shopId);

  return (
    <>
      <PageHead title="Gérer les titres">
        <Link href={shopPath(me.shop.slug, "/membres")}>← Membres</Link>
      </PageHead>
      <section className="panel" style={{ maxWidth: 620 }} aria-label="Titres">
        <p className="muted">Du plus haut au plus bas.</p>
        <TitleManager titles={titles} maxLength={TITLE_NAME_MAX} />
      </section>
    </>
  );
}
