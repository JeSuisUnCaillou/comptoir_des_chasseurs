import { ActivityTable } from "@/components/activity-table";
import { LiveSearch } from "@/components/live-search";
import { PageHead } from "@/components/page-head";
import { Pagination } from "@/components/pagination";
import { searchActivity, searchActivityCount } from "@/lib/activity";
import { requireMember } from "@/lib/auth/session";
import { PAGE_SIZE, offsetOf, pageParam, searchParam } from "@/lib/pagination";
import { shopPath, withQuery } from "@/lib/paths";
import { canActOn } from "@/lib/policies";

type Search = Record<"q" | "page", string | string[] | undefined>;

/** One search through everything written on the shop's sales, buybacks, cash and stock movements. */
export default async function Recherche({ searchParams }: { searchParams: Promise<Search> }) {
  const member = await requireMember();
  const path = shopPath(member.shop.slug, "/recherche");
  const search = await searchParams;
  const q = searchParam(search.q) || undefined;
  const page = pageParam(search.page);
  // This very page, to come back to after editing a line.
  const back = withQuery(path, { q, page: page > 1 ? String(page) : undefined });
  const [lines, total] = await Promise.all([
    searchActivity(member.shopId, q, { limit: PAGE_SIZE, offset: offsetOf(page) }),
    searchActivityCount(member.shopId, q),
  ]);

  return (
    <>
      <PageHead title="Recherche" />
      <section className="panel" aria-label="Mouvements trouvés">
        <div className="panel-head">
          <LiveSearch label="Chercher un texte" />
          <span className="small muted">{total} opération(s)</span>
        </div>
        <ActivityTable
          lines={lines}
          empty={q ? "Rien ne contient ce texte." : "Aucun mouvement."}
          shopSlug={member.shop.slug}
          back={back}
          canAct={(line) => canActOn(member, line)}
          showMember
        />
        <Pagination page={page} total={total} path={path} params={{ q }} label="Pages de la recherche" noun="opération" />
      </section>
    </>
  );
}
