import { ArrowLeftRight, Coins, ShoppingBasket, Wallet } from "lucide-react";
import Link from "next/link";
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
      <Action href={at("/inventaire/mouvement")} icon={<ArrowLeftRight size={16} />} label="Mouvement de stock" short="Stock" />
      <Action href={at("/achat-vente/achat")} icon={<ShoppingBasket size={16} />} label="Nouvel achat" short="Achat" />
      <Action href={at("/achat-vente/vente")} icon={<Coins size={16} />} label="Nouvelle vente" short="Vente" />
    </nav>
  );
}

function Action({ href, icon, label, short }: { href: string; icon: ReactNode; label: string; short: string }) {
  return (
    <Link className="btn topbar-action" href={href} title={label} aria-label={label}>
      {icon}
      <span className="label-full">{label}</span>
      <span className="label-short">{short}</span>
      <PendingSpinner testId="action-pending" />
    </Link>
  );
}
