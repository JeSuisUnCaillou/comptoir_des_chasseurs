import type { OfferSide } from "@/lib/db/schema";

/** The way a contact goes for an entry: a sale's buys from us, a purchase's sells to us. Pure. */
export function contactSide(kind: "vente" | "rachat"): OfferSide {
  return kind === "vente" ? "buys" : "sells";
}

export type ContactKind = "fournisseur" | "client" | "les-deux" | "contact";

export const CONTACT_KIND_LABELS: Record<ContactKind, string> = {
  fournisseur: "Fournisseur",
  client: "Client",
  "les-deux": "Fournisseur et client",
  contact: "Contact",
};

/** What a contact is to the shop, from the way their merchandise goes. Pure. */
export function contactKind(offers: { side: OfferSide }[]): ContactKind {
  return contactKindOf(
    offers.some((o) => o.side === "sells"),
    offers.some((o) => o.side === "buys"),
  );
}

/** What a contact is to the shop, from whether they sell us and buy from us. Pure. */
export function contactKindOf(sells: boolean, buys: boolean): ContactKind {
  if (sells && buys) return "les-deux";
  if (sells) return "fournisseur";
  if (buys) return "client";
  return "contact";
}
