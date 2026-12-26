import { Fragment } from "react";
import { CalendarDays, Coins, Copy, PenLine, User } from "lucide-react";
import Link from "@/components/link";
import { ContractStepButton } from "@/components/contract-forms";
import { contractProgress, contractStatus, lineProgress } from "@/lib/contract-progress";
import type { ContractLine, ContractWithLines } from "@/lib/contracts";
import { formatDay, parisToday } from "@/lib/dates";
import { formatNumber, plural, septims } from "@/lib/pricing";

/** The question asked before undoing a contract's delivery, on its card and on its page. */
export function undeliverQuestion(name: string) {
  return `Annuler la livraison de ${name} ? Sa vente est annulée et ses marchandises reviennent dans le stock.`;
}

/** A bar filled to `percent`, read out as such. */
export function ProgressBar({ percent, label, done }: { percent: number; label: string; done: boolean }) {
  return (
    <div
      className={`progress${done ? " progress-done" : ""}`}
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
    >
      <span style={{ width: `${percent}%` }} />
    </div>
  );
}

/**
 * The buttons of an open contract asking for merchandises: once all are in
 * stock, « Prendre » takes them out; taken, « Reposer » puts them back and
 * « Livrer » delivers it. Nothing while stock is short. On its card and on its page.
 */
export function DeliverySteps({ contract, ready, taken }: { contract: ContractWithLines; ready: boolean; taken: boolean }) {
  if (taken) {
    return (
      <div className="contract-steps">
        <ContractStepButton
          id={contract.id}
          step="reposer"
          label="Reposer les marchandises"
          ariaLabel={`Reposer les marchandises de ${contract.name}`}
        />
        <ContractStepButton
          id={contract.id}
          step="livrer"
          label="Livrer les marchandises"
          primary
          ariaLabel={`Livrer les marchandises de ${contract.name}`}
          confirm={`Livrer ${contract.name} ?`}
        />
      </div>
    );
  }
  if (!ready) return null;
  return (
    <div className="contract-steps">
      <ContractStepButton
        id={contract.id}
        step="prendre"
        label="Prendre les marchandises"
        primary
        ariaLabel={`Prendre les marchandises de ${contract.name}`}
      />
    </div>
  );
}

/** A line's name: each merchandise it takes, a muted « ou » between them. */
export function LineName({ line }: { line: ContractLine }) {
  return (
    <span>
      {line.choices.map((c, i) => (
        <Fragment key={c.productId}>
          {i > 0 && <span className="muted"> ou </span>}
          {c.name}
        </Fragment>
      ))}
    </span>
  );
}

/** Under a line that takes several merchandises: the stock of each (« Smilodon 600 · Smilodon des Neiges 400 »). */
export function ChoicesStock({ line }: { line: ContractLine }) {
  if (line.choices.length < 2) return null;
  return (
    <span className="small muted">
      {line.choices.map((c) => `${c.name} ${formatNumber(c.stock)}`).join(" · ")}
    </span>
  );
}

/**
 * A contract's card: each merchandise it asks for against the stock now, and
 * how far the whole is (for a single one, its percentage on its line).
 * `editHref` is the address of its page, for a gérant; `today`
 * ("YYYY-MM-DD", in Paris) tells an open contract past its day.
 * `canDeliver` (`canDeliver` of `lib/policies.ts`) shows its buttons to take
 * its merchandises out of the stock, put them back, and deliver it;
 * `canReceive` (a gérant) puts the septims of a delivered one in the till,
 * and undoes its delivery. `duplicateHref`, on a paid one, opens a new
 * contract filled in like it. `className` is added to the card's own.
 * A paid one is greyed out (`contract-card-done`): it is over.
 */
export function ContractCard({
  contract,
  editHref,
  today,
  canDeliver,
  canReceive,
  duplicateHref,
  className,
}: {
  contract: ContractWithLines;
  editHref?: string;
  today: string;
  canDeliver?: boolean;
  canReceive?: boolean;
  duplicateHref?: string;
  className?: string;
}) {
  const duplicate = contract.paid && duplicateHref;
  const { lines } = contract;
  const progress = contractProgress(lines);
  const { allReady, late, taken, out } = contractStatus(contract, today);
  return (
    <article
      className={`contract-card${allReady || taken ? " contract-card-ready" : ""}${contract.paid ? " contract-card-done" : ""}${className ? ` ${className}` : ""}`}
      aria-label={contract.name}
    >
      <div className="contract-card-head">
        <div className="badges">
          {contract.paid ? (
            <span className="badge badge-green">Payé</span>
          ) : contract.delivered ? (
            <span className="badge badge-blue">Livré, argent attendu</span>
          ) : taken ? (
            <span className="badge badge-blue">Pris par {contract.takenBy}</span>
          ) : allReady ? (
            <span className="badge badge-green">Prêt à livrer</span>
          ) : (
            <span className="badge badge-gold">En cours</span>
          )}
          {late && <span className="badge badge-red">Échéance passée</span>}
        </div>
        {editHref && (
          <Link className="btn btn-small btn-ghost" href={editHref} aria-label={`Modifier ${contract.name}`}>
            Modifier
          </Link>
        )}
      </div>
      <h3>{contract.name}</h3>
      <p className="contract-meta">
        {contract.client && (
          <span>
            <User size={15} aria-hidden /> {contract.client}
          </span>
        )}
        {contract.dueOn && (
          <span>
            <CalendarDays size={15} aria-hidden /> Pour le {formatDay(contract.dueOn)}
          </span>
        )}
        {contract.price != null && (
          <span>
            <Coins size={15} aria-hidden /> {septims(contract.price)}
          </span>
        )}
        <span>
          <PenLine size={15} aria-hidden /> Créé le {formatDay(parisToday(contract.createdAt))}
        </span>
      </p>
      {lines.length === 0 ? (
        <p className="small muted">Aucune marchandise demandée pour l&apos;instant.</p>
      ) : out ? (
        <ul className="contract-lines" aria-label={`Marchandises de ${contract.name}`}>
          {lines.map((line) => (
            <li key={line.id}>
              <div className="contract-line-head">
                <LineName line={line} />
                <span className="contract-line-count">
                  <strong>{formatNumber(line.quantity)}</strong>{" "}
                  <span className="small muted">{plural(line.unit, line.quantity)}</span>
                </span>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <>
          {lines.length > 1 && (
            <>
              <div className="contract-total">
                <span>
                  <strong>{progress.percent} %</strong>{" "}
                  <span className="small muted">
                    {formatNumber(progress.ready)} marchandise{progress.ready > 1 ? "s" : ""} prête
                    {progress.ready > 1 ? "s" : ""} sur {formatNumber(progress.total)}
                  </span>
                </span>
              </div>
              <ProgressBar percent={progress.percent} label={`Progression de ${contract.name}`} done={allReady} />
            </>
          )}
          <ul className="contract-lines" aria-label={`Marchandises de ${contract.name}`}>
            {lines.map((line) => {
              const p = lineProgress(line);
              return (
                <li key={line.id}>
                  <div className="contract-line-head">
                    <LineName line={line} />
                    <span className="contract-line-count">
                      <strong>
                        {formatNumber(p.ready)} / {formatNumber(line.quantity)}
                      </strong>{" "}
                      <span className="small muted">{plural(line.unit, line.quantity)}</span>
                    </span>
                  </div>
                  <ProgressBar percent={p.percent} label={line.productName} done={p.done} />
                  <span className={`small ${p.done ? "plus" : "muted"}`}>
                    {lines.length === 1 && `${p.percent} % · `}
                    {p.done ? "Prêt" : `Manque ${formatNumber(p.missing)} ${plural(line.unit, p.missing)}`}
                    {line.stock > line.quantity && ` · ${formatNumber(line.stock)} en stock`}
                  </span>
                  <ChoicesStock line={line} />
                </li>
              );
            })}
          </ul>
        </>
      )}
      {canDeliver && !contract.delivered && lines.length > 0 && <DeliverySteps contract={contract} ready={allReady} taken={taken} />}
      {((canReceive && contract.delivered) || duplicate) && (
        <div className="contract-steps">
          {canReceive && !contract.paid && (
            <ContractStepButton
              id={contract.id}
              step="payer"
              label={`Mettre ${septims(contract.price ?? 0)} en caisse`}
              primary
              ariaLabel={`Mettre ${septims(contract.price ?? 0)} en caisse pour ${contract.name}`}
            />
          )}
          {canReceive && contract.delivered && (
            <ContractStepButton
              id={contract.id}
              step="annuler"
              label="Annuler la livraison"
              ariaLabel={`Annuler la livraison de ${contract.name}`}
              confirm={undeliverQuestion(contract.name)}
            />
          )}
          {duplicate && (
            <Link className="btn" href={duplicate} aria-label={`Dupliquer ${contract.name}`}>
              <Copy size={16} aria-hidden /> Dupliquer
            </Link>
          )}
        </div>
      )}
    </article>
  );
}
