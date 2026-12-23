import { ArrowLeft } from "lucide-react";
import Link from "@/components/link";
import { CashMovementForm } from "@/components/cash-movement-form";
import { PageHead } from "@/components/page-head";
import { requireMember } from "@/lib/auth/session";
import { shopPath } from "@/lib/paths";
import { hasPending, pendingTotals, tillTotals } from "@/lib/register";

/** /achat-vente/caisse: septims in or out of the till, with no merchandise; gérants alone. */
export default async function MouvementDeCaisse() {
  const member = await requireMember(["gerant"]);
  const at = (path: string) => shopPath(member.shop.slug, path);
  const [till, waiting] = await Promise.all([tillTotals(member.shopId), pendingTotals(member.shopId)]);
  const anyWaiting = hasPending(waiting);

  return (
    <>
      <PageHead title="Mouvement de caisse">
        Des septims entrent ou sortent de la caisse sans marchandise : salaires, apport ou retrait du gérant,
        correction…
      </PageHead>
      <p>
        <Link className="btn btn-small btn-ghost" href={at("/achat-vente")}>
          <ArrowLeft size={14} /> Retour au registre
        </Link>
      </p>
      <section className="panel" style={{ maxWidth: 760 }} aria-label="Inscrire un mouvement de caisse">
        <div className="eyebrow">Nouvelle écriture</div>
        <h2>Inscrire un mouvement de caisse</h2>
        <CashMovementForm
          balance={till.balance}
          waiting={
            anyWaiting && (
              <p className="notice" data-testid="caisse-en-attente">
                Des écritures ne sont pas encore en caisse.{" "}
                <Link href={at("/achat-vente?type=attente")}>Valide ou annule-les</Link> avant de compter : la caisse ne
                les compte pas.
              </p>
            )
          }
        />
      </section>
    </>
  );
}
