import type { ReactNode } from "react";
import Link from "@/components/link";
import { ActivityTable } from "@/components/activity-table";
import { LiveSearch } from "@/components/live-search";
import { PageHead } from "@/components/page-head";
import { Pagination } from "@/components/pagination";
import { searchActivity, searchActivityCount } from "@/lib/activity";
import { requireMember } from "@/lib/auth/session";
import { PAGE_SIZE, offsetOf, pageParam, searchParam } from "@/lib/pagination";
import { shopPath, withQuery } from "@/lib/paths";
import { canActOn } from "@/lib/policies";
import { productsMatching } from "@/lib/products";
import { contactsMatching } from "@/lib/suppliers";

/** Most merchandises and contacts named above the movements. */
const FOUND_LIMIT = 24;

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
  const at = (p: string) => shopPath(member.shop.slug, p);
  const [lines, total, products, contacts] = await Promise.all([
    searchActivity(member.shopId, q, { limit: PAGE_SIZE, offset: offsetOf(page) }),
    searchActivityCount(member.shopId, q),
    q ? productsMatching(member.shopId, q, FOUND_LIMIT) : [],
    q ? contactsMatching(member.shopId, q, FOUND_LIMIT) : [],
  ]);

  return (
    <>
      <PageHead title="Recherche" />
      <section className="panel" aria-label="Mouvements trouvés">
        <div className="panel-head">
          <LiveSearch label="Chercher un texte" />
          <span className="small muted">{total} opération(s)</span>
        </div>
        {products.length > 0 && (
          <Found title="Marchandises">
            {products.map((p) => (
              <Link key={p.id} className="badge found" href={at(`/inventaire/${p.id}`)}>
                {p.name}
              </Link>
            ))}
          </Found>
        )}
        {contacts.length > 0 && (
          <Found title="Contacts">
            {contacts.map((c) => (
              <Link key={c.id} className="badge found" href={withQuery(at("/contacts"), { q: c.name })}>
                {c.name}
              </Link>
            ))}
          </Found>
        )}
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

/** Merchandises or contacts the search found, each a link to its page. */
function Found({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="found-list" aria-label={title}>
      <h2 className="small muted">{title}</h2>
      <div className="badges">{children}</div>
    </section>
  );
}
