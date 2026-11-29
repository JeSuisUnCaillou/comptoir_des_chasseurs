import "server-only";
import type { Metadata } from "next";
import { headers } from "next/headers";
import type { MemberRole, Shop } from "@/lib/db/schema";
import { shopLogoPath } from "@/lib/logo";
import { slugOf } from "@/lib/paths";
import { shopLogoVersion } from "@/lib/shop-logos";
import { shopBySlug } from "@/lib/shops";

/** The app's name, as link previews and the browser tab show it outside shops. */
export const APP_NAME = "Codex enchanté";
export const APP_DESCRIPTION = "Stock, achats et ventes des boutiques d'un serveur de jeu de rôle";

type PagePreview = { page: string; description: string };

/**
 * What a link to each page of a shop says, by its address after the shop's
 * slug: the longest known prefix wins, so /contrats/12 reads as Contrats.
 * Never anything read from the shop's data but its name: whoever has a link
 * sees this, signed in or not.
 */
const PAGES: Record<string, PagePreview> = {
  "": { page: "Grand livre", description: "Le registre de la boutique : ventes, achats et caisse." },
  "a-regler": { page: "À régler", description: "Ce qu'il reste à faire avec la caisse et le stock." },
  "achat-vente": { page: "Achat / Vente", description: "Inscrire une vente ou un achat de la boutique." },
  "achat-vente/vente": { page: "Nouvelle vente", description: "Un client achète de la marchandise à la boutique." },
  "achat-vente/achat": { page: "Nouvel achat", description: "La boutique rachète de la marchandise." },
  "achat-vente/caisse": { page: "Mouvement de caisse", description: "Des septims entrent ou sortent de la caisse." },
  "achat-vente/modifier": { page: "Modifier une écriture", description: "Corriger les septims d'une écriture du registre." },
  tarifs: { page: "Tarifs", description: "Les prix de vente et de rachat des marchandises de la boutique." },
  marchandises: { page: "Marchandises", description: "Les marchandises de la boutique et leurs prix." },
  inventaire: { page: "Inventaire", description: "Le stock de la boutique, marchandise par marchandise." },
  "inventaire/mouvement": { page: "Mouvement de stock", description: "De la marchandise entre ou sort du stock." },
  "inventaire/regularisation": { page: "Régulariser le stock", description: "Remettre le stock d'accord avec le coffre." },
  contrats: { page: "Contrats", description: "Ce qu'on demande à la boutique, et où en est le stock pour le livrer." },
  "contrats/nouveau": { page: "Nouveau contrat", description: "Noter une commande passée à la boutique." },
  contacts: { page: "Contacts", description: "Les fournisseurs et les clients de la boutique." },
  "contacts/nouveau": { page: "Nouveau contact", description: "Ajouter un fournisseur ou un client de la boutique." },
  annonces: { page: "Annonces", description: "Les annonces laissées par les membres de la boutique." },
  carte: { page: "Carte", description: "Les lieux et les créatures notés par les membres de la boutique." },
  membres: { page: "Membres", description: "Les gérants et les employés de la boutique." },
  "mot-de-passe": { page: "Mon compte", description: "Le mot de passe et la connexion Discord." },
  reglages: { page: "Réglages", description: "Le nom, l'adresse et le logo de la boutique." },
};

function pageOf(rest: string[]): PagePreview | undefined {
  for (let n = Math.min(rest.length, 2); n >= 0; n--) {
    const known = PAGES[rest.slice(0, n).join("/")];
    if (known) return known;
  }
  return undefined;
}

export type LinkPreview = { title: string; description: string; image: string | null };

/**
 * The preview of a link to `path` (with or without its query string), for
 * Discord and other sites that show one: the page and its shop's name, and
 * the shop's logo when it has one. Read without any session, since Discord's
 * robot isn't signed in. Null for an address outside any existing shop.
 */
export async function shopLinkPreview(path: string): Promise<LinkPreview | null> {
  const slug = slugOf(path);
  const shop = slug ? await shopBySlug(slug) : undefined;
  if (!shop) return null;
  const rest = path.split(/[?#]/)[0].split("/").filter(Boolean).slice(1);
  const page = pageOf(rest) ?? PAGES[""];
  const logo = await shopLogoVersion(shop.id);
  return {
    title: `${page.page} · ${shop.name}`,
    description: page.description,
    // Discord shows no SVG: the app's own mark is left out.
    image: logo === null ? null : shopLogoPath(shop.slug, logo),
  };
}

/**
 * The preview of an invitation link: the shop it opens and the role it gives,
 * never the name of whoever it is meant for.
 */
export async function invitationLinkPreview(invitation: { shop: Shop; role: MemberRole }): Promise<LinkPreview> {
  const { shop, role } = invitation;
  const logo = await shopLogoVersion(shop.id);
  return {
    title: `Invitation · ${shop.name}`,
    description:
      role === "gerant"
        ? `Une invitation à gérer la boutique « ${shop.name} ».`
        : `Une invitation à rejoindre la boutique « ${shop.name} » comme employé.`,
    image: logo === null ? null : shopLogoPath(shop.slug, logo),
  };
}

/**
 * The page's metadata for a link preview: Open Graph title, description and
 * image (as an absolute address on the site being visited). The browser tab's
 * title is left alone.
 */
export async function previewMetadata(preview: LinkPreview): Promise<Metadata> {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const proto = h.get("x-forwarded-proto") ?? "https";
  const images = preview.image && host ? [{ url: new URL(preview.image, `${proto}://${host}`).href }] : undefined;
  return {
    description: preview.description,
    openGraph: { title: preview.title, description: preview.description, siteName: APP_NAME, type: "website", images },
  };
}
