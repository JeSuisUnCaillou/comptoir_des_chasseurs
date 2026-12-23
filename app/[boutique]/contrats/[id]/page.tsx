import { Copy } from "lucide-react";
import Link from "@/components/link";
import { notFound, redirect } from "next/navigation";
import {
  ContractForm,
  ContractLineForm,
  ContractStepButton,
  DeleteContractButton,
  LineChoicesEditor,
} from "@/components/contract-forms";
import { ChoicesStock, DeliverySteps, LineName, ProgressBar, undeliverQuestion } from "@/components/contract-card";
import { PageHead } from "@/components/page-head";
import { requireMember } from "@/lib/auth/session";
import { contractProgress, contractStatus, lineProgress } from "@/lib/contract-progress";
import { contractOf } from "@/lib/contracts";
import { formatDay, parisToday } from "@/lib/dates";
import { shopPath } from "@/lib/paths";
import { canActOn, isGerant } from "@/lib/policies";
import { formatNumber, plural, saleValue, septims } from "@/lib/pricing";
import { activeProducts } from "@/lib/products";
import { removeContractLine } from "../actions";

export default async function EditContract({ params }: { params: Promise<{ id: string }> }) {
  const member = await requireMember();
  const at = (path: string) => shopPath(member.shop.slug, path);
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const [contract, products] = await Promise.all([contractOf(member.shopId, id), activeProducts(member.shopId)]);
  if (!contract) notFound();
  // Gérants change any contract, a member those they wrote: the others go back to the list.
  if (!canActOn(member, contract)) redirect(at("/contrats"));
  // Saying the money is in, undoing a delivery and deleting stay with the gérants.
  const gerant = isGerant(member);
  const progress = contractProgress(contract.lines);
  const { allReady, taken, out } = contractStatus(contract, parisToday(new Date()));
  // Under its price, what it asks would sell for; an archived merchandise has no price any more.
  const value =
    contract.lines.length > 0
      ? saleValue(contract.lines.map((l) => ({ product: products.find((p) => p.id === l.productId), quantity: l.quantity })))
      : undefined;

  return (
    <>
      <PageHead title={contract.name}>
        <Link href={at("/contrats")}>← Contrats</Link>
      </PageHead>

      <section className="panel" style={{ maxWidth: 760 }}>
        <div className="eyebrow">Fiche</div>
        <h2>Le contrat</h2>
        <p className="small muted">Créé le {formatDay(parisToday(contract.createdAt))}</p>
        <ContractForm contract={contract} value={value} />
      </section>

      <section className="panel" style={{ maxWidth: 760 }}>
        <div className="eyebrow">Ce qu&apos;il demande</div>
        <h2>Marchandises</h2>
        {contract.lines.length === 0 ? (
          <p className="muted">Aucune marchandise demandée pour l&apos;instant.</p>
        ) : out ? (
          <ul className="contract-lines" aria-label="Marchandises demandées">
            {contract.lines.map((line) => (
              <li key={line.id}>
                <div className="contract-line-head">
                  <LineName line={line} />
                  <span className="contract-line-count">
                    {formatNumber(line.quantity)} {plural(line.unit, line.quantity)}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <>
            <p className="muted">
              {progress.percent} % · {progress.ready} sur {progress.total} prête{progress.ready > 1 ? "s" : ""}
            </p>
            <ul className="contract-lines" aria-label="Marchandises demandées">
              {contract.lines.map((line) => {
                const p = lineProgress(line);
                return (
                  <li key={line.id}>
                    <div className="contract-line-head">
                      <LineName line={line} />
                      <span className={`contract-line-count${p.done ? " plus" : ""}`}>
                        {formatNumber(line.stock)} / {formatNumber(line.quantity)} {plural(line.unit, line.quantity)}
                      </span>
                    </div>
                    <ProgressBar percent={p.percent} label={line.productName} done={p.done} />
                    <ChoicesStock line={line} />
                    <LineChoicesEditor contractId={contract.id} line={line} products={products}>
                      <form action={removeContractLine}>
                        <input type="hidden" name="id" value={line.id} />
                        <input type="hidden" name="contractId" value={contract.id} />
                        <button className="btn btn-small btn-ghost" type="submit" aria-label={`Retirer ${line.productName}`}>
                          Retirer
                        </button>
                      </form>
                    </LineChoicesEditor>
                  </li>
                );
              })}
            </ul>
          </>
        )}
        {contract.delivered ? (
          <p className="small muted">Le contrat est livré : ses marchandises ne changent plus.</p>
        ) : taken ? (
          <p className="small muted">Prises par {contract.takenBy} : repose-les pour les changer.</p>
        ) : (
          <>
            <h3>Demander une marchandise</h3>
            <p className="small muted">Choisir une marchandise déjà demandée remplace sa ligne.</p>
            <ContractLineForm contractId={contract.id} products={products} />
          </>
        )}
      </section>

      <section className="panel" style={{ maxWidth: 760 }}>
        <div className="eyebrow">Livraison et paiement</div>
        {!contract.delivered ? (
          <>
            <h2>Livrer</h2>
            <p className="muted">
              {contract.price
                ? `Ses ${septims(contract.price)} restent « pas encore en caisse » jusqu'à ce que l'argent soit reçu.`
                : "Sans prix, la vente est à 0 septim."}
            </p>
            <DeliverySteps contract={contract} ready={allReady} taken={taken} />
          </>
        ) : (
          <>
            <h2>{contract.paid ? "Livré et payé" : "Livré, argent attendu"}</h2>
            <p className="muted">
              {contract.paid
                ? "Les marchandises sont livrées et l'argent est en caisse."
                : `Les marchandises sont livrées. ${
                    contract.price ? `Quand les ${septims(contract.price)} arrivent` : "Quand l'argent arrive"
                  }, ${gerant ? "« Argent reçu » les met" : "un gérant les met"} en caisse.`}
            </p>
            {(gerant || contract.paid) && (
              <div className="contract-steps">
                {gerant && !contract.paid && <ContractStepButton id={contract.id} step="payer" label="Argent reçu" primary />}
                {gerant && (
                  <ContractStepButton
                    id={contract.id}
                    step="annuler"
                    label="Annuler la livraison"
                    confirm={undeliverQuestion(contract.name)}
                  />
                )}
                {contract.paid && (
                  <Link className="btn" href={at(`/contrats/nouveau?depuis=${contract.id}`)}>
                    <Copy size={16} aria-hidden /> Dupliquer
                  </Link>
                )}
              </div>
            )}
          </>
        )}
      </section>

      {gerant && (
        <section className="panel" style={{ maxWidth: 760 }}>
          <div className="eyebrow">Attention</div>
          <h2>Supprimer</h2>
          <p className="muted">
            Le contrat et ce qu&apos;il demande disparaissent.{" "}
            {taken ? "Ses marchandises prises reviennent dans le stock" : "Le stock ne bouge pas"}, et une vente déjà
            inscrite par sa livraison reste au registre.
          </p>
          <DeleteContractButton id={contract.id} name={contract.name} />
        </section>
      )}
    </>
  );
}
