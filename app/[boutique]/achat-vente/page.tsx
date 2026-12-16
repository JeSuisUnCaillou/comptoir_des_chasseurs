import { Coins, ShoppingBasket, Wallet } from "lucide-react";
import Link from "next/link";
import { MemberDateFilters } from "@/components/member-date-filters";
import { WeekPicker } from "@/components/week-picker";
import { PageHead } from "@/components/page-head";
import { Pagination } from "@/components/pagination";
import { RegisterTable } from "@/components/register-table";
import { TillStat } from "@/components/till-stat";
import { requireMember } from "@/lib/auth/session";
import { isGerant } from "@/lib/policies";
import { shopPath } from "@/lib/paths";
import { septims } from "@/lib/pricing";
import { PAGE_SIZE, offsetOf, pageParam, param } from "@/lib/pagination";
import { CASH_KINDS, isCashKind, signedAmount } from "@/lib/transaction-kinds";
import { memberNames } from "@/lib/members";
import { listPeriod, weekList } from "@/lib/weeks";
import {
  entryLines,
  hasPending,
  pendingTotals,
  registerCount,
  registerEntries,
  shopWeekEnds,
  tillTotals,
  toSettle,
  type RegisterFilter,
} from "@/lib/register";

type Search = Record<"type" | "employe" | "semaine" | "du" | "au" | "page" | "inscrit" | "modifie", string | string[] | undefined>;


/** What the "Opération" filter offers, and the lines each shows. */
const OPERATIONS = {
  vente: { kinds: ["vente"] },
  rachat: { kinds: ["rachat"] },
  caisse: { kinds: [...CASH_KINDS] },
  attente: { tillPending: true },
} satisfies Record<string, Pick<RegisterFilter, "kinds" | "tillPending">>;

function asOperation(value: string | undefined) {
  return value && Object.hasOwn(OPERATIONS, value) ? (value as keyof typeof OPERATIONS) : undefined;
}

export default async function AchatVente({ searchParams }: { searchParams: Promise<Search> }) {
  const member = await requireMember();
  const at = (path: string) => shopPath(member.shop.slug, path);
  const PATH = at("/achat-vente");
  const search = await searchParams;
  const operation = asOperation(param(search.type));
  const page = pageParam(search.page);
  const [authors, { opened, ends }] = await Promise.all([memberNames(member.shopId), shopWeekEnds(member.shop)]);
  // The latest first.
  const weeks = weekList(
    opened,
    ends.map((e) => e.declaredAt),
  ).reverse();
  const { week, du, au, from, to } = listPeriod(
    { du: param(search.du), au: param(search.au), semaine: param(search.semaine) },
    weeks,
  );
  const author = authors.find((a) => String(a.id) === param(search.employe));
  const employe = author && String(author.id);
  const filters = { type: operation, employe, semaine: week && String(week.number), du, au };
  const filter: RegisterFilter = {
    ...(operation && OPERATIONS[operation]),
    memberId: author?.id,
    from,
    to,
  };

  const [entries, total, totals, waiting] = await Promise.all([
    registerEntries(member.shopId, filter, { limit: PAGE_SIZE, offset: offsetOf(page) }),
    registerCount(member.shopId, filter),
    tillTotals(member.shopId, filter),
    pendingTotals(member.shopId, filter),
  ]);
  const anyWaiting = hasPending(waiting);
  const filtered = Boolean(operation || employe || week || du || au);
  // Coming back from the entry form: confirm the lines just written, in the order they were typed.
  const writtenIds = (param(search.inscrit) ?? "").split(",").map(Number);
  const written = writtenIds.flatMap((id) => entries.filter((e) => e.id === id));
  const first = written[0];
  // Coming back from editing an entry's septims: its lines, and their new total.
  const editedId = Number(param(search.modifie));
  const edited = Number.isInteger(editedId) && editedId > 0 ? await entryLines(member.shopId, editedId) : [];

  return (
    <>
      <PageHead title="Achat / Vente" />
      <div className="big-actions">
        <Link className="big-action" href={`${PATH}/achat`}>
          <ShoppingBasket size={28} />
          <span>
            <strong>Nouvel achat</strong>
            <span className="small muted">On rachète de la marchandise à quelqu&apos;un.</span>
          </span>
        </Link>
        <Link className="big-action" href={`${PATH}/vente`}>
          <Coins size={28} />
          <span>
            <strong>Nouvelle vente</strong>
            <span className="small muted">Un client nous achète de la marchandise.</span>
          </span>
        </Link>
        {isGerant(member) && (
          <Link className="big-action" href={`${PATH}/caisse`}>
            <Wallet size={28} />
            <span>
              <strong>Mouvement de caisse</strong>
              <span className="small muted">Des septims entrent ou sortent, sans marchandise.</span>
            </span>
          </Link>
        )}
      </div>

      {first && (
        <p className="notice" role="status">
          {isCashKind(first.kind) ? (
            <>
              Mouvement inscrit : {first.label},{" "}
              {septims(signedAmount(first.kind, first.amount), { signed: true })}
              {first.tillPending ? ", pas encore en caisse" : ""}.
            </>
          ) : (
            <>
              {first.kind === "vente" ? "Vente inscrite" : "Achat inscrit"} :{" "}
              {written.map((e) => `${e.quantity} × ${e.label}`).join(", ")},{" "}
              {septims(written.reduce((sum, e) => sum + e.amount, 0))}
              {written.length > 1 ? " au total" : ""}
              {first.tillPending ? ", pas encore en caisse" : ""}.
            </>
          )}
        </p>
      )}
      {edited.length > 0 && (
        <p className="notice" role="status">
          Écriture modifiée : {septims(signedAmount(edited[0].kind, edited.reduce((sum, e) => sum + e.amount, 0)), { signed: true })}
          {edited.length > 1 ? " au total" : ""}.
        </p>
      )}
      <section className="panel" aria-labelledby="registre">
        <div className="eyebrow">Toutes les écritures</div>
        <h2 id="registre">Registre des achats, ventes et mouvements de caisse</h2>
        <MemberDateFilters path={PATH} label="Filtrer le registre" filters={filters} members={authors} employe={employe} du={du} au={au}
          week={<WeekPicker path={PATH} weeks={weeks} value={week?.number ?? null} params={filters} />}
        >
          <label className="small muted" htmlFor="r-type">
            Opération
          </label>
          <select id="r-type" name="type" defaultValue={operation ?? ""}>
            <option value="">Toutes</option>
            <option value="vente">Ventes</option>
            <option value="rachat">Achats</option>
            <option value="caisse">Mouvements de caisse</option>
            <option value="attente">Pas encore en caisse</option>
          </select>
        </MemberDateFilters>
        <div className="stats">
          <TillStat title={filtered ? "Caisse (selon le filtre)" : "Caisse depuis l'ouverture"} till={totals} testId="totaux-registre" />
          {anyWaiting && (
            <div className="stat" data-testid="en-attente">
              <div className="stat-label">Pas encore en caisse</div>
              <div className="stat-value muted">{septims(waiting.balance, { signed: true })}</div>
              <div className="small muted">
                {septims(toSettle(waiting).deposit)} à déposer · {septims(toSettle(waiting).take)} à prendre, pas encore dans la caisse
              </div>
            </div>
          )}
        </div>
        <RegisterTable entries={entries} member={member} shopSlug={member.shop.slug} highlight={[...written, ...edited].map((e) => e.id)} />
        <Pagination page={page} total={total} path={PATH} params={filters} label="Pages du registre" />
      </section>
    </>
  );
}
