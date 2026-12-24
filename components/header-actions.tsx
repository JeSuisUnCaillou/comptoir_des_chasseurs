import { ArrowDownToLine, ArrowLeftRight, Coins, ShoppingBasket, Wallet } from "lucide-react";
import Link from "@/components/link";
import type { ReactNode } from "react";
import { PendingSpinner } from "@/components/nav-link";

/**
 * The four ways to write in the register, in the header of every page of a
 * shop, all alike: the cash movement for gérants alone. Where the header is
 * short of room, each keeps its icon and one word (« Caisse », « Achat »...).
 */
export function HeaderActions({ at, gerant }: { at: (path: string) => string; gerant: boolean }) {
  return (
    <nav className="topbar-actions" aria-label="Inscrire au registre">
      {gerant && (
        <Action href={at("/achat-vente/caisse")} icon={<Wallet size={16} />} label="Mouvement de caisse" short="Caisse" />
      )}
      <StockMovementAction at={at} />
      <Action href={at("/achat-vente/achat")} icon={<ShoppingBasket size={16} />} label="Nouvel achat" short="Achat" />
      <Action href={at("/achat-vente/vente")} icon={<Coins size={16} />} label="Nouvelle vente" short="Vente" />
    </nav>
  );
}

/** « Mouvement de stock », in the header. */
function StockMovementAction({ at }: { at: (path: string) => string }) {
  return <Action href={at("/inventaire/mouvement")} icon={<ArrowLeftRight size={16} />} label="Mouvement de stock" short="Stock" />;
}

/**
 * « Déposer du stock », in the bar of the map (which has no header): back from
 * a hunt, the Mouvement de stock form opens on « Déposer du stock ».
 */
export function DepositStockAction({ at, className }: { at: (path: string) => string; className?: string }) {
  return (
    <Action
      href={at(`/inventaire/mouvement?sens=${STOCK_IN}`)}
      icon={<ArrowDownToLine size={16} />}
      label="Déposer du stock"
      short="Déposer"
      className={className}
    />
  );
}

/** The `sens` of /inventaire/mouvement that opens the form on « Déposer du stock ». */
export const STOCK_IN = "entree";

function Action({
  href,
  icon,
  label,
  short,
  className = "btn topbar-action",
}: {
  href: string;
  icon: ReactNode;
  label: string;
  short: string;
  className?: string;
}) {
  return (
    <Link className={className} href={href} title={label} aria-label={label}>
      {icon}
      <span className="label-full">{label}</span>
      <span className="label-short">{short}</span>
      <PendingSpinner testId="action-pending" />
    </Link>
  );
}
