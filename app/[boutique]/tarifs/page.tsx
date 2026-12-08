import { redirect } from "next/navigation";
import { requireMember } from "@/lib/auth/session";
import { shopPath } from "@/lib/paths";

/** The prices now live with the stock, on the Marchandises page: old links land there. */
export default async function Tarifs() {
  const member = await requireMember();
  redirect(shopPath(member.shop.slug, "/inventaire"));
}
