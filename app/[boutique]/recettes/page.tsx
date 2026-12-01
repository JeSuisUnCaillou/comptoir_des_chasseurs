import { CalendarDays, FlaskConical, Hammer, Plus, User } from "lucide-react";
import Link from "next/link";
import { PageHead } from "@/components/page-head";
import { CancelFabricationButton, FinishFabricationForm, StartFabricationForm } from "@/components/recipe-forms";
import { requireMember } from "@/lib/auth/session";
import { param } from "@/lib/pagination";
import { shopPath } from "@/lib/paths";
import { canActOn } from "@/lib/policies";
import { formatNumber, plural } from "@/lib/pricing";
import { fabricationTitle } from "@/lib/recipe-rules";
import { fabricationsUnderWay, shopRecipes } from "@/lib/recipes";

type Search = Record<"recette" | "fabrication", string | string[] | undefined>;

const dateTime = new Intl.DateTimeFormat("fr-FR", { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Paris" });

/** « 3 × Cuir », with its unit when it has one other than the piece. */
function Items({
  lines,
  label,
}: {
  lines: {
    productId: number;
    productName: string;
    unit: string;
    quantity: number;
    stock?: number;
    archived?: boolean;
  }[];
  label: string;
}) {
  return (
    <ul className="contract-lines" aria-label={label}>
      {lines.map((l) => (
        <li key={l.productId}>
          <div className="contract-line-head">
            <span>{l.productName}</span>
            <span className="contract-line-count">
              <strong>{formatNumber(l.quantity)}</strong>{" "}
              <span className="small muted">{plural(l.unit, l.quantity)}</span>
            </span>
          </div>
          {l.archived ? (
            <span className="small minus">Archivée : à remplacer</span>
          ) : (
            l.stock !== undefined && (
              <span className={`small ${l.stock >= l.quantity ? "muted" : "minus"}`}>
                {formatNumber(l.stock)} en stock
              </span>
            )
          )}
        </li>
      ))}
    </ul>
  );
}

/**
 * /<slug>/recettes: the shop's recipes, and its fabrications under way. A
 * fabrication takes its resources from the stock first, then lays its
 * products in it once they are made.
 */
export default async function Recettes({ searchParams }: { searchParams: Promise<Search> }) {
  const member = await requireMember();
  const at = (path: string) => shopPath(member.shop.slug, path);
  const search = await searchParams;
  const [recipes, underWay] = await Promise.all([shopRecipes(member.shopId), fabricationsUnderWay(member.shopId)]);
  const started = param(search.fabrication);
  const saved = param(search.recette);

  return (
    <>
      <PageHead title="Recettes">
        Ce que la boutique fabrique : les ressources sortent du stock, puis les produits fabriqués y entrent.
      </PageHead>

      {started && underWay.some((f) => String(f.id) === started) && (
        <p className="notice" role="status">
          Ressources prises : la fabrication est en cours. Pose ses produits dans l&apos;inventaire une fois fabriqués.
        </p>
      )}
      {saved && recipes.some((r) => String(r.id) === saved) && (
        <p className="notice" role="status">
          Recette enregistrée.
        </p>
      )}

      {underWay.length > 0 && (
        <section className="section-gap" aria-labelledby="en-cours">
          <div className="panel-head">
            <div>
              <div className="eyebrow">Ressources prises</div>
              <h2 id="en-cours">
                <Hammer size={18} style={{ verticalAlign: "-2px" }} /> Fabrications en cours
              </h2>
            </div>
          </div>
          <div className="contract-grid">
            {underWay.map((f) => {
              const title = fabricationTitle(f.name, f.times);
              return (
                <article key={f.id} className="contract-card" aria-label={`Fabrication ${title}`}>
                  <div className="contract-card-head">
                    <span className="badge badge-gold">En cours</span>
                  </div>
                  <h3>{title}</h3>
                  <p className="contract-meta">
                    <span>
                      <User size={15} aria-hidden /> {f.member}
                    </span>
                    <span>
                      <CalendarDays size={15} aria-hidden /> {dateTime.format(f.createdAt)}
                    </span>
                  </p>
                  {f.taken.length > 0 && (
                    <p className="small muted">
                      Pris : {f.taken.map((t) => `${formatNumber(t.quantity)} × ${t.productName}`).join(", ")}
                    </p>
                  )}
                  <h4 className="recipe-step">Fabriqué</h4>
                  <FinishFabricationForm id={f.id} name={title} products={f.products} />
                  {canActOn(member, f) && (
                    <div className="recipe-cancel">
                      <CancelFabricationButton id={f.id} name={title} />
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </section>
      )}

      <section className="panel section-gap">
        <div className="panel-head">
          <div>
            <div className="eyebrow">Ressources → produits</div>
            <h2>
              <FlaskConical size={18} style={{ verticalAlign: "-2px" }} /> Les recettes
            </h2>
          </div>
          <Link className="btn btn-small" href={at("/recettes/nouvelle")}>
            <Plus size={14} /> Nouvelle recette
          </Link>
        </div>
        <p className="muted" style={{ margin: 0 }}>
          {recipes.length === 0
            ? "Aucune recette pour l'instant."
            : "Choisis combien de fois, prends les ressources : elles sortent du stock. Les produits y entrent quand tu les poses."}
        </p>
      </section>

      {recipes.length > 0 && (
        <section className="section-gap" aria-label="Recettes">
          <div className="contract-grid">
            {recipes.map((r) => (
              <article key={r.id} className="contract-card" aria-label={r.name}>
                <div className="contract-card-head">
                  <span className={`badge ${r.possible > 0 ? "badge-green" : "badge-gold"}`}>
                    {r.archived.length > 0
                      ? "Marchandise archivée"
                      : r.possible > 0
                        ? `De quoi la faire ${formatNumber(r.possible)} fois`
                        : "Ressources manquantes"}
                  </span>
                  <Link
                    className="btn btn-small btn-ghost"
                    href={at(`/recettes/${r.id}`)}
                    aria-label={`Modifier ${r.name}`}
                  >
                    Modifier
                  </Link>
                </div>
                <h3>{r.name}</h3>
                <h4 className="recipe-step">Prend</h4>
                <Items lines={r.inputs} label={`Ressources de ${r.name}`} />
                <h4 className="recipe-step">Donne</h4>
                <Items lines={r.outputs.map(({ stock: _stock, ...l }) => l)} label={`Produits de ${r.name}`} />
                <StartFabricationForm
                  recipeId={r.id}
                  name={r.name}
                  possible={r.possible}
                  archived={r.archived[0]}
                />
              </article>
            ))}
          </div>
        </section>
      )}
    </>
  );
}
