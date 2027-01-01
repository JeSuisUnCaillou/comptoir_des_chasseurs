import type { ReactNode } from "react";
import Link from "@/components/link";
import { ActivityTable } from "@/components/activity-table";
import { LiveSearch } from "@/components/live-search";
import { PageHead } from "@/components/page-head";
import { Pagination } from "@/components/pagination";
import { MemberDateFilters } from "@/components/member-date-filters";
import { WeekPicker } from "@/components/week-picker";
import { ACTIVITY_OPERATIONS, searchActivity, searchActivityCount, type ActivityFilter, type ActivityOperation } from "@/lib/activity";
import { memberNames } from "@/lib/members";
import { shopWeeks } from "@/lib/register";
import { listPeriod } from "@/lib/weeks";
import { requireMember } from "@/lib/auth/session";
import { PAGE_SIZE, offsetOf, pageParam, param, searchParam } from "@/lib/pagination";
import { shopPath, withQuery } from "@/lib/paths";
import { canActOn } from "@/lib/policies";
import { productsMatching } from "@/lib/products";
import { contactsMatching } from "@/lib/suppliers";

/** Most merchandises and contacts named above the movements. */
const FOUND_LIMIT = 24;

type Search = Record<"q" | "type" | "employe" | "semaine" | "du" | "au" | "page", string | string[] | undefined>;

function asOperation(value: string | undefined) {
  return ACTIVITY_OPERATIONS.find((o) => o === value) as ActivityOperation | undefined;
}

/** One search through everything written on the shop's sales, buybacks, cash and stock movements. */
export default async function Recherche({ searchParams }: { searchParams: Promise<Search> }) {
  const member = await requireMember();
  const path = shopPath(member.shop.slug, "/recherche");
  const search = await searchParams;
  const q = searchParam(search.q) || undefined;
  const page = pageParam(search.page);
  const operation = asOperation(param(search.type));
  const [authors, oldest] = await Promise.all([memberNames(member.shopId), shopWeeks(member.shop)]);
  // The latest first.
  const weeks = oldest.reverse();
  const { week, du, au, from, to } = listPeriod(
    { du: param(search.du), au: param(search.au), semaine: param(search.semaine) },
    weeks,
  );
  const author = authors.find((a) => String(a.id) === param(search.employe));
  const employe = author && String(author.id);
  const filters = { q, type: operation, employe, semaine: week && String(week.number), du, au };
  const filter: ActivityFilter = { q, operation, memberId: author?.id, from, to };
  const filtered = Boolean(q || operation || employe || week || du || au);
  // This very page, to come back to after editing a line.
  const back = withQuery(path, { ...filters, page: page > 1 ? String(page) : undefined });
  const at = (p: string) => shopPath(member.shop.slug, p);
  const [lines, total, products, contacts] = await Promise.all([
    searchActivity(member.shopId, filter, { limit: PAGE_SIZE, offset: offsetOf(page) }),
    searchActivityCount(member.shopId, filter),
    q ? productsMatching(member.shopId, q, FOUND_LIMIT) : [],
    q ? contactsMatching(member.shopId, q, FOUND_LIMIT) : [],
  ]);

  return (
    <>
      <PageHead title="Recherche" />
      <section className="panel" aria-label="Mouvements trouvés">
        {/* The text, the operation and the member on a line; the week and the dates under them. */}
        <div className="search-bar">
          <LiveSearch label="Chercher un texte" />
          <MemberDateFilters grid autoSubmit path={path} label="Filtrer la recherche" filters={filters} members={authors} employe={employe} du={du} au={au}
          week={<WeekPicker path={path} weeks={weeks} value={week?.number ?? null} params={filters} />}
        >
          <input type="hidden" name="q" defaultValue={q ?? ""} />
          <span className="filter-pair">
            <label className="small muted" htmlFor="s-type">
              Opération
            </label>
            <select id="s-type" name="type" defaultValue={operation ?? ""}>
              <option value="">Toutes</option>
              <option value="vente">Ventes</option>
              <option value="rachat">Achats</option>
              <option value="caisse">Mouvements de caisse</option>
              <option value="stock">Mouvements de stock</option>
              <option value="attente">Pas encore en caisse</option>
            </select>
          </span>
          </MemberDateFilters>
        </div>
        <p className="small muted search-total">{total} opération(s)</p>
        {products.length > 0 && (
          <Found title="Marchandises">
            {products.map((p) => (
              <Link key={p.id} className="found-link" href={at(`/inventaire/${p.id}`)}>
                {p.name}
              </Link>
            ))}
          </Found>
        )}
        {contacts.length > 0 && (
          <Found title="Contacts">
            {contacts.map((c) => (
              <Link key={c.id} className="found-link" href={withQuery(at("/contacts"), { q: c.name })}>
                {c.name}
              </Link>
            ))}
          </Found>
        )}
        <ActivityTable
          lines={lines}
          empty={filtered ? "Aucun mouvement ne correspond." : "Aucun mouvement."}
          shopSlug={member.shop.slug}
          back={back}
          canAct={(line) => canActOn(member, line)}
          showMember
        />
        <Pagination page={page} total={total} path={path} params={filters} label="Pages de la recherche" noun="opération" />
      </section>
    </>
  );
}

/** Merchandises or contacts the search found, each a link to its page. */
function Found({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="found-list" aria-label={title}>
      <h2>{title}</h2>
      <div className="found-links">{children}</div>
    </section>
  );
}
