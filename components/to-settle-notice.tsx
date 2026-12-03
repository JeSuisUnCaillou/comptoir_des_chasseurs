import { Hourglass } from "lucide-react";
import Link from "next/link";
import { septims } from "@/lib/pricing";
import { toSettle, type Till } from "@/lib/register";

/**
 * At the top of every page, for the member signed in: what they still have to
 * settle with the till (the net of what goes in and out) or the chest, and their fabrications under way, leading to their « À régler » page. Nothing when all is settled.
 */
export function ToSettleNotice({
  mine,
  stock,
  fabrications,
  href,
}: {
  mine: Till;
  stock: number;
  fabrications: number;
  href: string;
}) {
  const { deposit, take } = toSettle(mine);
  if (deposit + take === 0 && stock === 0 && fabrications === 0) return null;
  // One phrase for the septims: the net, on the side it falls (nothing when even).
  const net = deposit - take;
  const what = [
    net > 0 && `${septims(net)} à mettre en caisse`,
    net < 0 && `${septims(-net)} à sortir de la caisse`,
    stock > 0 && `${stock} marchandise${stock >= 2 ? "s" : ""} à déposer`,
    fabrications > 0 && `${fabrications} fabrication${fabrications >= 2 ? "s" : ""} en cours`,
  ].filter(Boolean);
  return (
    <Link className="to-settle" href={href} data-testid="a-regler">
      <Hourglass size={16} aria-hidden />
      <span>
        <strong>À régler</strong>
        <span className="to-settle-detail">{what.join(" · ")}</span>
      </span>
    </Link>
  );
}
