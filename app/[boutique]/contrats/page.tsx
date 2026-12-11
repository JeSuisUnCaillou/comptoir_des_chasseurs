import { Plus, ScrollText } from "lucide-react";
import Link from "next/link";
import { ContractCard } from "@/components/contract-card";
import { PageHead } from "@/components/page-head";
import { Pagination } from "@/components/pagination";
import { requireMember } from "@/lib/auth/session";
import { PAID_PAGE_SIZE, openContracts, paidContracts, unpaidContracts } from "@/lib/contracts";
import { parisToday } from "@/lib/dates";
import { pageParam } from "@/lib/pagination";
import { shopPath } from "@/lib/paths";
import { canActOn, canDeliver, isGerant } from "@/lib/policies";

export default async function Contrats({ searchParams }: { searchParams: Promise<{ page?: string | string[] }> }) {
  const member = await requireMember();
  const at = (path: string) => shopPath(member.shop.slug, path);
  const page = pageParam((await searchParams).page);
  const [open, unpaid, paid] = await Promise.all([
    openContracts(member.shopId),
    unpaidContracts(member.shopId),
    paidContracts(member.shopId, page),
  ]);
  const today = parisToday();
  // Gérants change any contract, a member those they wrote.
  const editHref = (c: { id: number; memberId: number }) => (canActOn(member, c) ? at(`/contrats/${c.id}`) : undefined);

  return (
    <>
      <PageHead title="Contrats">Ce qu&apos;on nous demande, et où en est le stock pour le livrer.</PageHead>

      <section className="panel">
        <div className="panel-head">
          <div>
            <div className="eyebrow">Commandes à honorer</div>
            <h2>
              <ScrollText size={18} style={{ verticalAlign: "-2px" }} /> Contrats en cours
            </h2>
          </div>
          <Link className="btn btn-small" href={at("/contrats/nouveau")}>
            <Plus size={14} /> Nouveau contrat
          </Link>
        </div>
        <p className="muted" style={{ margin: 0 }}>
          {open.length === 0
            ? "Aucun contrat en cours."
            : "Chaque marchandise face au stock d'aujourd'hui. Deux contrats qui demandent la même marchandise comptent le même stock."}
        </p>
      </section>

      {open.length > 0 && (
        <section className="section-gap" aria-label="Contrats en cours">
          <div className="contract-grid">
            {open.map((c) => (
              <ContractCard key={c.id} contract={c} editHref={editHref(c)} today={today} canDeliver={canDeliver(member, c)} />
            ))}
          </div>
        </section>
      )}

      {unpaid.length > 0 && (
        <section className="section-gap" aria-label="Livrés, argent attendu">
          <div className="panel-head">
            <h2>Livrés, argent attendu</h2>
          </div>
          <div className="contract-grid">
            {unpaid.map((c) => (
              <ContractCard key={c.id} contract={c} editHref={editHref(c)} today={today} canReceive={isGerant(member)} />
            ))}
          </div>
        </section>
      )}

      {paid.total > 0 && (
        <section className="section-gap" aria-label="Contrats payés">
          <div className="panel-head">
            <h2>Contrats payés</h2>
          </div>
          <div className="contract-grid">
            {paid.contracts.map((c) => (
              <ContractCard
                key={c.id}
                contract={c}
                editHref={editHref(c)}
                today={today}
                canReceive={isGerant(member)}
                duplicateHref={at(`/contrats/nouveau?depuis=${c.id}`)}
              />
            ))}
          </div>
          <Pagination
            page={page}
            total={paid.total}
            path={at("/contrats")}
            size={PAID_PAGE_SIZE}
            label="Pages des contrats payés"
            noun="contrat"
          />
        </section>
      )}
    </>
  );
}
