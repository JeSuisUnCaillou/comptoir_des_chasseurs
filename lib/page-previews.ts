/**
 * What a link to a page of the app says where it's pasted (Discord…), page by
 * page. Pure: no database, no session.
 */

/** The app's name, as link previews and the browser tab show it outside shops. */
export const APP_NAME = "Codex enchanté";
export const APP_DESCRIPTION = "Stock, achats et ventes des boutiques d'un serveur de jeu de rôle";

/**
 * What a link shows where it's pasted. `image` is an address on the site, a
 * PNG: Discord shows no SVG. `siteName`, the small line above the title, is
 * left out of the bards' page, which is apart from the shops.
 */
export type LinkPreview = { title: string; description: string; image: string; siteName?: string };

/** The app's mark as a PNG (public/icon.svg drawn by `npm run apercus`). */
export const APP_PREVIEW_IMAGE = "/apercu-codex.png";

/** Outside shops, or for a shop that doesn't exist: the app itself. */
export const APP_PREVIEW: LinkPreview = {
  title: APP_NAME,
  description: APP_DESCRIPTION,
  image: APP_PREVIEW_IMAGE,
  siteName: APP_NAME,
};

/** The bards' page: nothing of the app or its shops, its own mark (public/bardes.svg). */
export const BARDES_PREVIEW: LinkPreview = {
  title: "Les bardes de Libreciel",
  description: "Les musiques des bardes de Libreciel.",
  image: "/apercu-bardes.png",
};

/** A link to one of the bards' songs: its title and artist, on the page's preview. */
export function songPreview(song: { title: string; artist: string }): LinkPreview {
  return { ...BARDES_PREVIEW, title: `${song.title} · ${song.artist}` };
}

export type PagePreview = { page: string; description: string };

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
  tarifs: { page: "Marchandises", description: "Le stock et les prix de la boutique, marchandise par marchandise." },
  marchandises: { page: "Gérer les marchandises", description: "Ajouter des marchandises et régler la boutique." },
  inventaire: { page: "Marchandises", description: "Le stock et les prix de la boutique, marchandise par marchandise." },
  "inventaire/mouvement": { page: "Mouvement de stock", description: "De la marchandise entre ou sort du stock." },
  "inventaire/depot-captures": { page: "Déposer par captures", description: "Mettre au coffre des objets de son inventaire, lus sur des captures." },
  "inventaire/regularisation": { page: "Régulariser le stock", description: "Remettre le stock d'accord avec le coffre." },
  recettes: { page: "Recettes", description: "Ce que la boutique fabrique : les ressources prises, les produits posés." },
  "recettes/nouvelle": { page: "Nouvelle recette", description: "Noter ce qu'une fabrication prend et ce qu'elle donne." },
  "etat-des-stocks": { page: "État des stocks", description: "Ce qu'il faut racheter, face au stock voulu." },
  semaines: { page: "Semaines", description: "Les chiffres de chaque semaine, du lundi au dimanche." },
  contrats: { page: "Contrats", description: "Ce qu'on demande à la boutique, et où en est le stock pour le livrer." },
  "contrats/nouveau": { page: "Nouveau contrat", description: "Noter une commande passée à la boutique." },
  contacts: { page: "Contacts", description: "Les fournisseurs et les clients de la boutique." },
  "contacts/nouveau": { page: "Nouveau contact", description: "Ajouter un fournisseur ou un client de la boutique." },
  annonces: { page: "Annonces", description: "Les annonces laissées par les membres de la boutique." },
  carte: { page: "Carte", description: "Les lieux et les créatures notés par les membres de la boutique : chacun ajoute ceux qu'il connaît et corrige ceux qui sont faux." },
  membres: { page: "Membres", description: "Les gérants et les employés de la boutique." },
  recherche: { page: "Recherche", description: "Retrouver un texte écrit dans les ventes, les achats, la caisse et le stock." },
  "mot-de-passe": { page: "Mon compte", description: "Le mot de passe et la connexion Discord." },
  reglages: { page: "Réglages", description: "Le nom, l'adresse et le logo de la boutique." },
};

/** What a link to `path` (/<slug>/…, with or without its query string) says of its page. */
export function pagePreview(path: string): PagePreview {
  const rest = path.split(/[?#]/)[0].split("/").filter(Boolean).slice(1);
  for (let n = Math.min(rest.length, 2); n > 0; n--) {
    const known = PAGES[rest.slice(0, n).join("/")];
    if (known) return known;
  }
  return PAGES[""];
}
