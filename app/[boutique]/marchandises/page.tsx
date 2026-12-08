import Link from "next/link";
import { PageHead } from "@/components/page-head";
import { ProductForm } from "@/components/product-form";
import { requireMember } from "@/lib/auth/session";
import { MAX_AMOUNT } from "@/lib/forms";
import { shopPath } from "@/lib/paths";
import { septims } from "@/lib/pricing";
import { MAX_PRIVILEGED_GROUPS, privilegedGroups } from "@/lib/privileged-groups";
import { CategoryManager } from "@/components/category-manager";
import { shopCategories } from "@/lib/categories";
import { archivedProducts } from "@/lib/products";
import { blacksmithLeatherPrice } from "@/lib/settings";
import { PrivilegedGroupsForm } from "@/components/privileged-groups-form";
import { restoreProduct, saveBlacksmithPrice } from "./actions";

export default async function Marchandises() {
  const member = await requireMember(["gerant"]);
  const at = (path: string) => shopPath(member.shop.slug, path);
  const [archived, blacksmith, privileged, categories] = await Promise.all([
    archivedProducts(member.shopId),
    blacksmithLeatherPrice(member.shopId),
    privilegedGroups(member.shopId),
    shopCategories(member.shopId),
  ]);
  const groups = privileged.map(({ id, name }) => ({ id, name }));

  return (
    <>
      <PageHead title="Gérer les marchandises">
        Ajouter une marchandise et régler la boutique.
      </PageHead>

      <div className="cols section-gap">
        <section className="panel" aria-labelledby="ajout">
          <div className="eyebrow">Nouvelle référence</div>
          <h2 id="ajout">Ajouter une marchandise</h2>
          <ProductForm groups={groups} categories={categories} />
        </section>
        <div className="panel-stack">
          <section className="panel" aria-labelledby="privilegies">
            <div className="eyebrow">Réglage</div>
            <h2 id="privilegies">Clients privilégiés</h2>
            <p className="muted">
              Chaque groupe de clients privilégiés a ses propres prix de rachat, à fixer sur chaque marchandise. Par
              exemple : les citoyens d&apos;une ville, les membres d&apos;une guilde, les Compagnons, les habitués.
            </p>
            <PrivilegedGroupsForm groups={groups} max={MAX_PRIVILEGED_GROUPS} />
          </section>
          <section className="panel" aria-labelledby="forgeron">
            <div className="eyebrow">Réglage</div>
            <h2 id="forgeron">Rachat du cuir par le forgeron</h2>
            <p className="muted">
              Sert à calculer le bénéfice sur les peaux. Prix actuel : {septims(blacksmith)}.
            </p>
            <form action={saveBlacksmithPrice} className="inline-form">
              <input
                name="value"
                type="number"
                min={0}
                max={MAX_AMOUNT}
                defaultValue={blacksmith}
                aria-label="Prix du cuir chez le forgeron"
              />
              <button className="btn btn-small" type="submit">
                Enregistrer
              </button>
            </form>
          </section>
          <section className="panel" aria-labelledby="categories">
            <div className="eyebrow">Réglage</div>
            <h2 id="categories">Catégories</h2>
            <p className="muted">
              Elles rangent les marchandises dans la page Marchandises et les formulaires, dans cet ordre :
              glisse-les par leur poignée pour le changer. Une catégorie se supprime une fois vide.
            </p>
            <CategoryManager categories={categories} />
          </section>
        </div>
      </div>

      {/* The others are changed by the pencil of their line on the Marchandises page. */}
      {archived.length > 0 && (
        <section className="panel" aria-labelledby="archivees">
          <h2 id="archivees">Marchandises archivées</h2>
          <div className="table-wrap">
            <table className="stack-cards">
              <thead>
                <tr>
                  <th>Nom</th>
                  <th>Catégorie</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {archived.map((p) => (
                  <tr key={p.id}>
                    <td className="stack-title">
                      <strong>{p.name}</strong>
                    </td>
                    <td data-label="Catégorie">{p.categoryName}</td>
                    <td className="stack-aside">
                      <form action={restoreProduct} className="row-actions">
                        <input type="hidden" name="id" value={p.id} />
                        <button className="btn btn-small" type="submit" aria-label={`Restaurer ${p.name}`}>
                          Restaurer
                        </button>
                        <Link className="btn btn-small" href={at(`/marchandises/${p.id}`)} aria-label={`Modifier ${p.name}`}>
                          Modifier
                        </Link>
                      </form>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </>
  );
}
