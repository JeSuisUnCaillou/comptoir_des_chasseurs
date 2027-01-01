import { randomBytes } from "node:crypto";
// Fills a fresh preview database so it can be tried right away. This list is
// the one place that says what the seed adds (README.md points here); keep it
// in step with the code below. Runs on preview builds only, after the
// migrations, and only adds what is missing: it never overwrites anything.
// « Again » marks a sample put back on the next build once it is used up.
//
// - Accounts (scripts/preview/accounts.mjs): the gérant Lomone, super admin if
//   nobody is, and the gérante Aela, same password, never super admin.
// - In the comptoir's Membres: the employé Faendal, the deactivated Sven (same
//   password), and an employé invitation link (again once taken).
// - Stock while none was ever moved.
// - Two privileged groups, Citoyens d'Estemarche and Compagnons, with a price
//   on the leather (again once removed).
// - « Oeil de smilodon » in the Composants alchimiques (again once emptied).
// - Four announcements (a long one beside short ones), and the old app's suppliers, while the comptoir has
//   none of them; the customer Roy (again once deleted); Ulfgar, a contact
//   created by a sale, with its tag (again once deleted).
// - Purchases and sales of several lines (Jarl de Vendeaume, Markir, Do'Dran,
//   Faendal…), some waiting for the till, and two cash movements waiting for
//   it (again once all are settled or cancelled).
// - An open contract, « Commande de la semaine (exemple) », partly in stock,
//   one line taking Smilodon or Smilodon des neiges (again while none is open); a recipe, Cuir and Flèches d'acier into a Kit
//   débutant (again while none is left).
// - On the map of Bordeciel: points with creatures, one with a count, and two
//   places, a grotte and a tertre (again once all are removed).
// - On the map of Bordeciel, two caves around Vendeaume listing their creatures
//   with their count, and a smilodon's pin beside them, so that the smilodons'
//   filter shows a cave (again once removed or emptied). Added on a copy of
//   production too, marked « preview ».
// - A second shop, « La Taverne du Port » (/taverne-du-port), Aela gérante,
//   with its categories, three merchandises and an announcement.
//
// - The end of last week declared on Sunday at 21:30 by Lomone, unless one
//   was declared that Sunday or Monday (again each week). Added on a copy of
//   production too.
// - Two game names tied to Biche, « deer pelt » and « doe pelt », shown in its
//   Modifier form, while the comptoir has none (again once removed). Added on a copy
//   of production too, marked « preview ».
// - Since this week's Monday, sales,
//   buybacks and stock put in by Lomone and Aela, so that Membres shows their
//   share bars (again once a new week starts). Unlike the others, this one
//   is added on a copy of production too: real data from before the copy
//   leaves those bars empty.
// - Since this week's Monday, a sale of a delivered contract by Lomone and one
//   by Aela, so that their sales bar in Membres shows its dark green part
//   (again once a new week starts). Added on a copy of production too.
// - Two contracts delivered and paid this week, « Commande livrée 1 (preview) »
//   and 2, while the comptoir has fewer delivered this week, so that the Grand
//   livre shows them after its open ones (again once a new week starts). Added
//   on a copy of production too.
// - Since this week's Monday, a stock regularization by Lomone, marked so, and
//   one movement of hers that is not, to mark by « Modifier » (again once a
//   new week starts). Added on a copy of production too.
//
// - Two titles in the comptoir, coloured, Flèche d'argent for Aela and Flèche de bronze
//   for Faendal (again while the comptoir has none). Added on a copy of
//   production too, marked « (preview) », Aela's alone.
//
// - Aela's account awaits the Discord username « aela..preview » (one Discord
//   refuses, so nobody signs in with it), shown on her page « Modifier » to
//   the super admin, while she has no Discord (again once unlinked). Added
//   on a copy of production too.
//
// - Thirty songs on the bards' page by five artists, sent by « Barde
//   d'exemple (preview) », so the album scrolls and filters (again once
//   removed). Their files are a short sample put in the preview's storage by
//   scripts/bardes-bucket.mjs. Added on a copy of production too, marked
//   « (preview) ».
//
// - The État des stocks of the Grand livre: Smilodon or Smilodon des neiges
//   and Cuir short of what is wanted, the merchandise with the most stock to buy no
//   more of, while the comptoir follows nothing (again once all removed).
//   Added on a copy of production too.
//
// - « Flèches (preview) », a merchandise outside the members' activity, and,
//   since this week's Monday, Aela's arrows: 500 put in, her 360 of the week
//   taken out, and 80 sold for 15 septims, listed in her activity but counted
//   neither there nor in Membres (again once a new week starts). Added on a
//   copy of production too.
//
// - « Fléchière de Vendeaume (preview) », a contact whose prices are for lots
//   (15 septims for 80 flèches), shown for one unit (its offers again once all
//   removed). Added on a copy of production too.
//
// - Two meats with a wholesale price, « Viande de gros (preview) » per unit
//   and « Gigot en lot (preview) » per lot, so the Marchandises lines show it
//   (again once removed or unpriced). Added on a copy of production too.
//
// - A contact « Marchand d'exemple (preview) », so that searching
//   « preview » on Recherche shows a contact above the movements (again once
//   removed). Added on a copy of production too.
//
// Once production was copied into it (scripts/preview/copy-prod.mjs), only the
// accounts, the week end, the titles, the share, contract, delivered contracts, regularization, arrows, wholesale, lot prices, État des stocks, search contact and song samples
// are added: nothing else on top of the real data.
import nextEnv from "@next/env";
import postgres from "postgres";
import { connectionOptions, migrationUrl } from "../lib/db/url.mjs";
import { ensurePreviewAccounts, GERANT, holdsProdCopy, SECOND_GERANT } from "./preview/accounts.mjs";
import { PREVIEW_SONGS, previewSongPath, previewSongSize } from "./preview/songs.mjs";

nextEnv.loadEnvConfig(process.cwd());
if (process.env.VERCEL_ENV !== "preview") {
  console.log("Seed preview ignoré (pas une preview).");
  process.exit(0);
}

// Starting stock, by product name.
const STOCK = {
  Biche: 12,
  Loup: 8,
  Ours: 3,
  Renard: 15,
  Cuir: 40,
  Venaison: 120,
  "Viande d'horqueur": 60,
  "Flèches d'acier": 220,
  "Kit débutant": 5,
  Smilodon: 4,
  "Smilodon des neiges": 3,
};

// The comptoir's privileged groups and their price for a leather (the usual one is 4).
const PRIVILEGED = [
  ["Citoyens d'Estemarche", 5],
  ["Compagnons", 6],
];

// A few parchments for the board, oldest first: a long one, and short ones
// that stack beside it on a wide screen.
const ANNOUNCEMENTS = [
  {
    title: "Prix de la marmite",
    body: [
      "Soupe de venaison",
      "+20 faim, +10 % de régénération d'endurance pendant 2 heures.",
      "Guilde : 7 septims\nCommande de 40 et plus : 7 septims\nAutres : 8 septims",
      "Soupe aux légumes",
      "+20 faim, +10 % de régénération de santé pendant 2 heures.",
      "Guilde : 5 septims\nCommande de 40 et plus : 5 septims\nAutres : 6 septims",
      "Pâté au poulet",
      "+20 faim, +20 de portage pendant 2 heures.",
      "Guilde : 9 septims\nCommande de 40 et plus : 9 septims\nAutres : 10 septims",
    ].join("\n\n"),
    pin: "viande",
  },
  {
    title: "Contrat de la taverne",
    body: "À livrer chaque semaine si possible :\n\n100 venaison\n100 pattes de vasard\n50 viandes de chèvre",
    pin: "viande",
  },
  {
    title: "Infos",
    body: "Un Khajiit s'est proposé pour racheter régulièrement nos viandes. Voyez avec moi avant de lui vendre.",
    pin: "hache",
  },
  {
    title: "URGENT",
    body: "Commande de 700 défenses de horqueurs pour dimanche : chassez ces bêtes en priorité.",
    pin: "couteau",
  },
];

// Purchases and sales of several lines, some whose septims are not in the
// till yet, to see entries as blocks and try « … septims pris / déposés »:
// [kind, counterparty, waiting for the till, [product name, quantity, septims]].
const SAMPLES = [
  ["vente", "Jarl de Vendeaume", false, [["Flèches d'acier", 50, 25], ["Venaison", 10, 15]]],
  ["rachat", "Markir", false, [["Biche", 3, 6], ["Renard", 4, 4], ["Ours", 1, 5]]],
  ["vente", "Do'Dran", true, [["Cuir", 5, 25], ["Kit débutant", 1, 30]]],
  ["rachat", "Faendal", true, [["Cuir", 10, 30], ["Loup", 2, 8], ["Venaison", 20, 20]]],
  ["vente", "Taverne de la Jument pie", true, [["Venaison", 30, 45], ["Viande d'horqueur", 10, 15]]],
];
// An open contract of the comptoir, partly in stock: [product name, quantity
// asked, other products the line takes as well].
const CONTRACT = {
  name: "Commande de la semaine (exemple)",
  client: "Jarl de Vendeaume",
  price: 1500,
  lines: [
    ["Cuir", 120],
    ["Venaison", 60],
    ["Loup", 8],
    ["Smilodon", 10, ["Smilodon des neiges"]],
  ],
};
// A recipe of the comptoir, to try its two steps: [product name, quantity] taken, then made.
const RECIPE = {
  inputs: [
    ["Cuir", 2],
    ["Flèches d'acier", 20],
  ],
  outputs: [["Kit débutant", 1]],
};
const SAMPLE_NOTE = "Exemple d'écriture groupée (preview)";
const SHARE_NOTE = "Exemple pour les barres de Membres (preview)";

// The share sample, by account: [kind, septims] lines off stock, then units put in.
const SHARES = [
  { username: GERANT.username, lines: [["vente", 300], ["rachat", 40]], stockIn: 3 },
  { username: SECOND_GERANT.username, lines: [["vente", 120], ["rachat", 90]], stockIn: 1 },
];
// Sales of a delivered contract, this week: [username, septims]. No contract
// row: the id matches nothing, as for a deleted contract.
const CONTRACT_SHARE_NOTE = "Contrat « Commande d'exemple » (preview)";
const CONTRACT_SHARES = [
  [GERANT.username, 150],
  [SECOND_GERANT.username, 60],
];
const REGULARIZATION_NOTE = "Régularisation du stock (preview)";
const UNMARKED_NOTE = "Coffre recompté, à marquer comme régularisation (preview)";
const CASH_NOTE = "Exemple de mouvement de caisse pas encore en caisse (preview)";
/** Cash movements waiting for the till: [kind, label, amount, counterparty]. */
const CASH_SAMPLES = [
  ["sortie", "Salaires", 40, "Faendal"],
  ["entree", "Apport du gérant", 150, null],
];

// Points on the comptoir's map of Bordeciel (shipped with the app, migration
// 0037): [name, the creature of that name (migration 0038) or null, x, y, how
// many, kind of place (lib/places.ts)]. Put back once all are removed.
const MAP_POINTS = [
  ["Col des smilodons", "Smilodon des neiges", 0.62, 0.3],
  ["Plage aux horqueurs", "Horqueur", 0.72, 0.1],
  ["Tanière de la forêt", "Ours", 0.36, 0.75],
  ["Tertre ancien", "Draugr", 0.47, 0.42],
  ["Clairière aux cerfs", "Cervidés", 0.42, 0.55],
  ["Marais aux chaurus", "Chaurus", 0.3, 0.27],
  ["Camp de chasse", null, 0.56, 0.6],
  ["", "Mammouth", 0.52, 0.36, 3],
];
// Places, put back whenever Bordeciel has none.
const MAP_PLACES = [
  ["Grotte des Os", null, 0.4, 0.33, null, "grotte"],
  ["", null, 0.58, 0.48, null, "tertre"],
];

// A second shop, with categories and goods of its own and a parchment.
const TAVERN = {
  name: "La Taverne du Port",
  slug: "taverne-du-port",
  categories: ["Boissons", "Plats"],
  products: [
    ["Hydromel Black-Briar", "Boissons", 24, 8],
    ["Ragoût de venaison", "Plats", 10, 5],
    ["Pain de miel", "Plats", 30, 2],
  ],
  announcement: {
    title: "Soirée des bardes",
    body: "Vendredi soir, hydromel à moitié prix pour qui chante.",
  },
};

// The old app's suppliers, with what they sell: [product name, septims, units].
const SUPPLIERS = [
  {
    name: "Do'Dran",
    place: "Vendeaume",
    notes: "Représentant Kajitt",
    offers: [["Patte de vasard", 1, 6], ["Venaison", 1, 1], ["Viande d'horqueur", 1, 2], ["Viande de chèvre", 1, 2]],
  },
  {
    name: "Markir",
    place: "Blancherive",
    notes: "Représentant des Guerriers-Nés",
    offers: [["Biche", 2, 1], ["Smilodon", 3, 1], ["Venaison", 1, 1]],
  },
  {
    name: "Swennec Roche-Ebène",
    place: "Pierre de Shor",
    notes: "Famille Roche-Ebène",
    offers: [["Cuir", 3, 1], ["Venaison", 2, 1]],
  },
];

// A customer: what he buys from us, [product name, septims, units]. Put back
// whenever he is missing, so a deleted Roy comes again on the next preview.
const CUSTOMER = {
  name: "Roy",
  place: "Vendeaume",
  notes: "Nous achète du cuir et le revend plus cher à Solitude",
  buys: [["Cuir", 5, 1], ["Venaison", 2, 1]],
};

// A contact as a sale under an unknown name creates it.
const FROM_SALE = { name: "Ulfgar", notes: "Chasseur de Morthal, passe chaque semaine", buys: ["Venaison", 2, 1] };

/** Midnight on this week's Monday in Paris, in SQL: weeks run Monday to Sunday (lib/weeks.ts). */
const THIS_MONDAY = "date_trunc('week', now() at time zone 'Europe/Paris') at time zone 'Europe/Paris'";

const SONG_ARTISTS = ["Lydia", "Mikael", "Sven", "Talsgar", "Lurbuk"];
const SONG_TITLES = [
  "Ragnar le Rouge", "L'Âge de l'oppression", "Les Contes de Sovngarde", "Le Dragonborn arrive",
  "La Chute du Fort-Neige", "Le Serment de l'été", "Brume sur Libreciel", "La Chanson du chasseur",
  "Les Neiges de Vendeaume", "Le Cerf blanc", "Chant pour Kynareth", "Le Retour du mammouth",
];

/**
 * Thirty songs, six by each artist, from a bard of the preview: the album is
 * long enough to scroll and to filter. Their files (`preview/chanson-N.mp3`)
 * are uploaded by scripts/bardes-bucket.mjs. A removed song comes back.
 */
async function addSongsSample(tx) {
  const [bard] = await tx`
    insert into bards (discord_id, name) values ('preview-exemple', 'Barde d''exemple (preview)')
    on conflict (discord_id) do update set name = excluded.name
    returning id`;
  for (let n = 1; n <= PREVIEW_SONGS; n++) {
    const title = `${SONG_TITLES[(n - 1) % SONG_TITLES.length]} ${Math.ceil(n / SONG_TITLES.length)} (preview)`;
    const artist = SONG_ARTISTS[(n - 1) % SONG_ARTISTS.length];
    await tx`
      insert into songs (bard_id, title, artist, path, size, created_at)
      values (${bard.id}, ${title}, ${artist}, ${previewSongPath(n)}, ${previewSongSize()}, now() - ${`${n} minutes`}::interval)
      on conflict (path) do nothing`;
  }
}

/**
 * The end of last week declared on Sunday at 21:30 by Lomone, when nobody
 * declared one that Sunday or this Monday: the Grand livre and the Semaines
 * show a week cut at the hour of the salaries.
 */
async function addWeekEndSample(tx) {
  const monday = tx.unsafe(THIS_MONDAY);
  const [{ declared }] = await tx`
    select count(*)::int as declared from week_ends
    where shop_id = 1 and declared_at >= ${monday} - interval '1 day' and declared_at < ${monday} + interval '1 day'`;
  if (declared > 0) return;
  await tx`
    insert into week_ends (shop_id, member_id, declared_at)
    select 1, id, ${monday} - interval '150 minutes' from members where username = ${GERANT.username}`;
  console.log("Fin de la semaine passée déclarée dimanche à 21:30 par Lomone.");
}

/** The share sample, once per week: Membres counts the week going on, since Monday. */
async function addShareSample(tx) {
  const since = tx.unsafe(THIS_MONDAY);
  const [{ shared }] = await tx`
    select count(*)::int as shared from transactions
    where shop_id = 1 and notes = ${SHARE_NOTE} and created_at >= ${since} and cancelled_at is null`;
  if (shared === 0) {
    const [product] = await tx`select id from products where shop_id = 1 and not archived order by id limit 1`;
    for (const { username, lines, stockIn } of SHARES) {
      const [member] = await tx`select id from members where username = ${username}`;
      for (const [kind, amount] of lines) {
        await tx`
          insert into transactions (shop_id, kind, label, quantity, amount, counterparty, notes, member_id)
          values (1, ${kind}, ${kind === "vente" ? "Vente d'exemple" : "Achat d'exemple"}, 1, ${amount}, 'Exemple', ${SHARE_NOTE}, ${member.id})`;
      }
      if (product) {
        const [moved] = await tx`update products set stock = stock + ${stockIn} where id = ${product.id} returning stock`;
        await tx`
          insert into stock_movements (shop_id, product_id, delta, stock_after, member_id, reason)
          values (1, ${product.id}, ${stockIn}, ${moved.stock}, ${member.id}, ${SHARE_NOTE})`;
      }
    }
    console.log("Ventes, achats et mises en stock d'exemple de Lomone et Aela ajoutés.");
  }
}

/**
 * Two contracts delivered and paid this week (no sale), while the comptoir
 * has fewer, so that the Grand livre fills its contracts up to three.
 */
async function addDeliveredContractsSample(tx) {
  const since = tx.unsafe(THIS_MONDAY);
  const [{ delivered }] = await tx`
    select count(*)::int as delivered from contracts
    where shop_id = 1 and delivered_at is not null and (created_at >= ${since} or delivered_at >= ${since})`;
  for (let i = delivered; i < 2; i++) {
    await tx`
      insert into contracts (shop_id, name, client, member_id, delivered_at)
      select 1, ${`Commande livrée ${i + 1} (preview)`}, 'Exemple', id, now() - ${`${2 - i} minutes`}::interval
      from members where username = ${GERANT.username}`;
  }
  if (delivered < 2) console.log("Contrats livrés d'exemple ajoutés.");
}

/** The contracts' part of the sales bars, once per week. */
async function addContractShareSample(tx) {
  const since = tx.unsafe(THIS_MONDAY);
  const [{ delivered }] = await tx`
    select count(*)::int as delivered from transactions
    where shop_id = 1 and notes = ${CONTRACT_SHARE_NOTE} and created_at >= ${since} and cancelled_at is null`;
  if (delivered > 0) return;
  for (const [username, amount] of CONTRACT_SHARES) {
    await tx`
      insert into transactions (shop_id, kind, label, quantity, amount, counterparty, notes, member_id, contract_id)
      select 1, 'vente', 'Vente d''exemple', 1, ${amount}, 'Exemple', ${CONTRACT_SHARE_NOTE}, id, 0
      from members where username = ${username}`;
  }
  console.log("Ventes de contrats d'exemple de Lomone et Aela ajoutées.");
}

/**
 * Game names, as counts from screenshots retain them (normalized), while the
 * comptoir has none: on a copy of production, marked « preview ».
 */
async function addAliasSample(tx, copy) {
  const [{ aliases }] = await tx`select count(*)::int as aliases from product_aliases where shop_id = 1`;
  if (aliases > 0) return;
  const mark = copy ? " preview" : "";
  for (const name of ["deer pelt", "doe pelt"]) {
    await tx`
      insert into product_aliases (shop_id, name, product_id)
      select 1, ${name + mark}, id from products where shop_id = 1 and name = 'Biche'
      on conflict do nothing`;
  }
  console.log("Noms alternatifs d'exemple ajoutés à Biche.");
}

/** A contact Recherche finds by « preview », on a copy of production too. */
async function addSearchContactSample(tx) {
  const [added] = await tx`
    insert into suppliers (shop_id, name, place, notes)
    values (1, 'Marchand d''exemple (preview)', 'Vendeaume', 'Pour essayer la recherche (preview)')
    on conflict (shop_id, name) do nothing
    returning id`;
  if (added) console.log("Contact d'exemple de la recherche ajouté.");
}

/**
 * The État des stocks of the Grand livre, while the comptoir follows nothing:
 * Smilodon and Smilodon des neiges together and Cuir short of what is wanted
 * (their figures only), and the merchandise with the most stock past it (« Ne
 * plus en racheter »). Wanted stocks are worked out from the stock now, so
 * the copy of production shows both too. Again once all are removed.
 */
async function addStockTargetsSample(tx) {
  const [{ followed }] = await tx`select count(*)::int as followed from stock_targets where shop_id = 1`;
  if (followed > 0) return;
  const named = async (names) =>
    tx`select id, stock from products where shop_id = 1 and not archived and name in ${tx(names)} order by array_position(${names}::text[], name)`;
  const [most] = await tx`
    select id, stock from products
    where shop_id = 1 and not archived and stock > 0 and name not in ('Smilodon', 'Smilodon des neiges', 'Cuir')
    order by stock desc, id limit 1`;
  const lines = [
    [await named(["Smilodon", "Smilodon des neiges"]), 569],
    [await named(["Cuir"]), 1200],
    [most ? [most] : [], null],
  ];
  let added = 0;
  for (const [products, missing] of lines) {
    if (products.length === 0) continue;
    const stock = products.reduce((sum, p) => sum + p.stock, 0);
    // Past it: half the stock; short of it: that many more than the stock.
    const quantity = missing == null ? Math.max(1, Math.floor(stock / 2)) : Math.max(0, stock) + missing;
    const [line] = await tx`insert into stock_targets (shop_id, quantity) values (1, ${quantity}) returning id`;
    for (const [position, p] of products.entries()) {
      await tx`insert into stock_target_products (target_id, product_id, position) values (${line.id}, ${p.id}, ${position})`;
    }
    added++;
  }
  if (added > 0) console.log("État des stocks d'exemple ajouté.");
}

/**
 * The regularization sample: a stock regularization by Lomone this week (a
 * badge in the history, its own line in Membres), and a movement of hers not
 * marked yet, to mark by « Modifier », again once marked.
 */
async function addRegularizationSample(tx) {
  const since = tx.unsafe(THIS_MONDAY);
  const [product] = await tx`select id from products where shop_id = 1 and not archived order by id limit 1`;
  const [member] = await tx`select id from members where username = ${GERANT.username}`;
  if (!product || !member) return;
  for (const [reason, delta, regularization] of [[REGULARIZATION_NOTE, 40, true], [UNMARKED_NOTE, 2, false]]) {
    const [{ present }] = await tx`
      select count(*)::int as present from stock_movements
      where shop_id = 1 and reason = ${reason} and regularization = ${regularization}
        and cancelled_at is null and created_at >= ${since}`;
    if (present > 0) continue;
    const [moved] = await tx`update products set stock = stock + ${delta} where id = ${product.id} returning stock`;
    await tx`
      insert into stock_movements (shop_id, product_id, delta, stock_after, member_id, reason, regularization, created_at)
      values (1, ${product.id}, ${delta}, ${moved.stock}, ${member.id}, ${reason}, ${regularization},
        -- Apart from each other and the samples above: one entry per member and instant.
        clock_timestamp() - ${regularization ? "1 minute" : "0 minutes"}::interval)`;
    console.log(`Exemple ajouté : ${reason}.`);
  }
}

const ARROWS = "Flèches (preview)";
const ARROWS_NOTE = "Flèches des chasseurs (preview)";
/**
 * A merchandise outside the members' activity, made so if it is missing, and
 * Aela's arrows of the week: in her activity, counted nowhere.
 */
async function addArrowsSample(tx) {
  const since = tx.unsafe(THIS_MONDAY);
  await tx`
    insert into products (shop_id, name, category_id, unit, buy_price, buy_qty, sell_price, sell_qty, outside_activity)
    select 1, ${ARROWS}, id, 'flèche', 15, 80, 15, 80, true from product_categories
    where shop_id = 1 order by (name = 'Autres ressources') desc, id limit 1
    on conflict (shop_id, name) do nothing`;
  const [product] = await tx`select id from products where shop_id = 1 and name = ${ARROWS} and not archived`;
  const [member] = await tx`select id from members where username = ${SECOND_GERANT.username}`;
  if (!product || !member) return;
  const [{ present }] = await tx`
    select count(*)::int as present from transactions
    where shop_id = 1 and notes = ${ARROWS_NOTE} and cancelled_at is null and created_at >= ${since}`;
  if (present > 0) return;
  for (const [delta, reason] of [[500, "Flèches fabriquées (preview)"], [-360, "Mes 360 flèches de la semaine (preview)"]]) {
    const [moved] = await tx`
      update products set stock = stock + ${delta} where id = ${product.id} and stock + ${delta} >= 0 returning stock`;
    if (!moved) continue;
    await tx`
      insert into stock_movements (shop_id, product_id, delta, stock_after, member_id, reason, created_at)
      values (1, ${product.id}, ${delta}, ${moved.stock}, ${member.id}, ${reason},
        -- One entry per movement: apart from each other and the samples above.
        clock_timestamp() - ${delta > 0 ? "3 minutes" : "2 minutes"}::interval)`;
  }
  const [sold] = await tx`update products set stock = stock - 80 where id = ${product.id} and stock >= 80 returning stock`;
  if (sold) {
    const [line] = await tx`
      insert into transactions (shop_id, kind, product_id, label, quantity, amount, counterparty, notes, member_id, created_at)
      values (1, 'vente', ${product.id}, ${ARROWS}, 80, 15, 'Un chasseur', ${ARROWS_NOTE}, ${member.id},
        -- A sale of its own, not one entry with the share sample's.
        clock_timestamp() - '1 minute'::interval)
      returning id, created_at`;
    await tx`
      insert into stock_movements (shop_id, product_id, delta, stock_after, member_id, reason, transaction_id, created_at)
      values (1, ${product.id}, -80, ${sold.stock}, ${member.id}, 'Vente · Un chasseur', ${line.id}, ${line.created_at})`;
  }
  console.log("Exemple ajouté : les flèches d'Aela, hors activité.");
}

const BULK_SAMPLES = [
  // name, unit, buy, sell, bulk from, bulk price, bulk per
  ["Viande de gros (preview)", "pièce", 1, 3, 200, 2, 1],
  ["Gigot en lot (preview)", "pièce", 1, 2, 400, 15, 80],
];
/** Two meats with a wholesale price, made or repriced if it was taken off. */
async function addBulkSample(tx) {
  for (const [name, unit, buy, sell, min, price, qty] of BULK_SAMPLES) {
    await tx`
      insert into products (shop_id, name, category_id, unit, buy_price, sell_price, bulk_min, bulk_price, bulk_qty)
      select 1, ${name}, id, ${unit}, ${buy}, ${sell}, ${min}, ${price}, ${qty} from product_categories
      where shop_id = 1 order by meat desc, id limit 1
      on conflict (shop_id, name) do nothing`;
    await tx`
      update products set bulk_min = ${min}, bulk_price = ${price}, bulk_qty = ${qty}, archived = false
      where shop_id = 1 and name = ${name} and (bulk_min is null or bulk_price is null or archived)`;
  }
  console.log("Exemple ajouté : deux viandes au prix de gros.");
}

/**
 * A contact whose prices are for lots, shown as the price of one unit
 * (« 0,19 septim / flèche »): on a copy of production too, back when its
 * offers are gone.
 */
async function addLotPricesSample(tx) {
  const name = "Fléchière de Vendeaume (preview)";
  await tx`
    insert into suppliers (shop_id, name, place, notes)
    values (1, ${name}, 'Vendeaume', 'Vend ses flèches par carquois de 80.')
    on conflict (shop_id, name) do nothing`;
  const [{ offers }] = await tx`
    select count(*)::int as offers from supplier_offers o join suppliers s on s.id = o.supplier_id
    where s.shop_id = 1 and s.name = ${name}`;
  if (offers > 0) return;
  for (const [product, price, qty, side] of [[ARROWS, 15, 80, "sells"], ["Flèches d'acier", 1, 11, "sells"], ["Viande de chèvre", 5, 3, "buys"]]) {
    await tx`
      insert into supplier_offers (supplier_id, product_id, price, qty, side)
      select s.id, p.id, ${price}, ${qty}, ${side}
      from suppliers s join products p on p.shop_id = s.shop_id and p.name = ${product} and not p.archived
      where s.shop_id = 1 and s.name = ${name}
      on conflict do nothing`;
  }
  console.log("Contact d'exemple aux prix par lot ajouté.");
}

/**
 * The titles sample, while the comptoir has none: on a copy of production,
 * marked « (preview) » and given to Aela alone, the real members kept as they are.
 */
async function addTitleSample(tx, copy) {
  const mark = copy ? " (preview)" : "";
  // The sample of before colours came without colour: it takes them, the shop's own titles untouched.
  for (const [name, color] of [["Flèche d'argent", "argent"], ["Flèche de bronze", "bronze"]]) {
    await tx`
      update member_titles set color = ${color}
      where shop_id = 1 and name in (${name}, ${`${name} (preview)`}) and color is null`;
  }
  const [{ titles }] = await tx`select count(*)::int as titles from member_titles where shop_id = 1`;
  if (titles > 0) return;
  const given = [
    [`Flèche d'argent${mark}`, "argent", SECOND_GERANT.username],
    [`Flèche de bronze${mark}`, "bronze", copy ? null : "faendal"],
  ];
  for (const [position, [name, color, username]] of given.entries()) {
    const [title] = await tx`
      insert into member_titles (shop_id, name, color, position) values (1, ${name}, ${color}, ${position}) returning id`;
    if (username) {
      await tx`
        update shop_members set title_id = ${title.id}
        where shop_id = 1 and member_id = (select id from members where username = ${username})`;
    }
  }
  console.log("Titres d'exemple ajoutés au comptoir.");
}

/**
 * Two caves on the comptoir's Bordeciel listing their creatures, and a
 * smilodon beside them: put back when removed, filled again when emptied.
 */
async function addDwellersSample(tx, copy, memberId) {
  const mark = copy ? " (preview)" : "";
  const [bordeciel] = await tx`select id from shop_maps where shop_id = 1 and builtin = 'bordeciel'`;
  if (!bordeciel) return;
  const caves = [
    [`Grotte des Crocs${mark}`, 0.655, 0.37, [["Smilodon", 3], ["Squelette", 8], ["Loup", 5], ["Ragnard", 5], ["Draugr", 1]]],
    [`Grotte du Givre${mark}`, 0.6, 0.42, [["Smilodon des neiges", 2], ["Troll des glaces", 1], ["Spectre de glace", 4]]],
  ];
  const pins = [[`Col aux smilodons${mark}`, "Smilodon", 0.63, 0.33, 2]];
  let added = false;
  for (const [name, x, y, dwellers] of caves) {
    let [cave] = await tx`select id from map_points where map_id = ${bordeciel.id} and name = ${name} and place = 'grotte'`;
    if (!cave) {
      [cave] = await tx`
        insert into map_points (shop_id, map_id, name, place, x, y, member_id)
        values (1, ${bordeciel.id}, ${name}, 'grotte', ${x}, ${y}, ${memberId}) returning id`;
    }
    const [{ held }] = await tx`select count(*)::int as held from map_point_creatures where point_id = ${cave.id}`;
    if (held > 0) continue;
    for (const [creature, quantity] of dwellers) {
      await tx`
        insert into map_point_creatures (point_id, creature_id, quantity)
        select ${cave.id}, id, ${quantity} from map_creatures where shop_id = 1 and name = ${creature}
        on conflict do nothing`;
    }
    added = true;
  }
  for (const [name, creature, x, y, quantity] of pins) {
    const [pin] = await tx`select id from map_points where map_id = ${bordeciel.id} and name = ${name}`;
    if (pin) continue;
    await tx`
      insert into map_points (shop_id, map_id, name, creature_id, quantity, x, y, member_id)
      values (1, ${bordeciel.id}, ${name}, (select id from map_creatures where shop_id = 1 and name = ${creature}),
        ${quantity}, ${x}, ${y}, ${memberId})`;
  }
  if (added) console.log("Grottes d'exemple et leurs créatures posées sur la carte de Bordeciel.");
}

/** Aela awaits a Discord username, for the super admin's Discord block on « Modifier ». */
async function addDiscordSample(tx) {
  const set = await tx`
    update members set discord_username = 'aela..preview'
    where username = ${SECOND_GERANT.username} and discord_id is null and discord_username is null
      and not exists (select 1 from members where discord_username = 'aela..preview')`;
  if (set.count > 0) console.log("Discord en attente d'exemple donné à Aela.");
}

const { url, ssl } = connectionOptions(migrationUrl());
const sql = postgres(url, { ssl, max: 1, prepare: false, onnotice: () => {} });
try {
  await sql.begin(async (tx) => {
    const memberId = await ensurePreviewAccounts(tx);


    // On a fresh base as on a copy of production.
    await addBulkSample(tx);

    // A copy of production (scripts/preview/copy-prod.mjs) is tried as it is:
    // no sample on top of the real data but the accounts above and the share
    // sample, which the real data rarely shows.
    if (await holdsProdCopy(tx)) {
      await addWeekEndSample(tx);
      await addShareSample(tx);
      await addContractShareSample(tx);
      await addDeliveredContractsSample(tx);
      await addRegularizationSample(tx);
      await addArrowsSample(tx);
      await addLotPricesSample(tx);
      await addTitleSample(tx, true);
      await addDwellersSample(tx, true, memberId);
      await addAliasSample(tx, true);
      await addSongsSample(tx);
      await addDiscordSample(tx);
      await addStockTargetsSample(tx);
      await addSearchContactSample(tx);
      console.log("Copie de la prod : pas d'autres exemples ajoutés.");
      return;
    }

    const [{ posted }] = await tx`select count(*)::int as posted from announcements where shop_id = 1`;
    if (posted === 0) {
      for (const [i, { title, body, pin }] of ANNOUNCEMENTS.entries()) {
        await tx`
          insert into announcements (shop_id, title, body, pin, member_id, created_at)
          values (1, ${title}, ${body}, ${pin}, ${memberId}, now() - ${`${ANNOUNCEMENTS.length - i} hours`}::interval)`;
      }
      console.log("Annonces d'exemple affichées.");
    }

    const [{ listed }] = await tx`select count(*)::int as listed from suppliers where shop_id = 1`;
    if (listed === 0) {
      for (const { name, place, notes, offers } of SUPPLIERS) {
        const [{ id }] = await tx`
          insert into suppliers (shop_id, name, place, notes) values (1, ${name}, ${place}, ${notes}) returning id`;
        for (const [product, price, qty] of offers) {
          // Only merchandise this database knows.
          await tx`
            insert into supplier_offers (supplier_id, product_id, price, qty)
            select ${id}, id, ${price}, ${qty} from products where shop_id = 1 and name = ${product}`;
        }
      }
      console.log("Fournisseurs d'exemple ajoutés.");
    }

    const [customer] = await tx`
      insert into suppliers (shop_id, name, place, notes)
      values (1, ${CUSTOMER.name}, ${CUSTOMER.place}, ${CUSTOMER.notes})
      on conflict (shop_id, name) do nothing
      returning id`;
    if (customer) {
      for (const [product, price, qty] of CUSTOMER.buys) {
        await tx`
          insert into supplier_offers (supplier_id, product_id, price, qty, side)
          select ${customer.id}, id, ${price}, ${qty}, 'buys' from products where shop_id = 1 and name = ${product}`;
      }
      console.log("Client d'exemple Roy ajouté.");
    }

    // Back when deleted, so the tag can always be seen.
    const [fromSale] = await tx`
      insert into suppliers (shop_id, name, notes, from_transaction)
      values (1, ${FROM_SALE.name}, ${FROM_SALE.notes}, true)
      on conflict (shop_id, name) do nothing
      returning id`;
    if (fromSale) console.log("Contact d'exemple Ulfgar, créé lors d'une transaction, ajouté.");
    // With what the sale gave him, unless he already has a merchandise.
    const [venison, price, qty] = FROM_SALE.buys;
    await tx`
      insert into supplier_offers (supplier_id, product_id, price, qty, side)
      select s.id, p.id, ${price}, ${qty}, 'buys'
      from suppliers s join products p on p.shop_id = s.shop_id and p.name = ${venison}
      where s.shop_id = 1 and s.name = ${FROM_SALE.name} and s.from_transaction
        and not exists (select 1 from supplier_offers o where o.supplier_id = s.id)`;

    const [{ moved }] = await tx`select count(*)::int as moved from stock_movements`;
    if (moved === 0) {
      for (const [name, quantity] of Object.entries(STOCK)) {
        const [product] = await tx`
          update products set stock = stock + ${quantity}
          where shop_id = 1 and name = ${name} returning id, stock`;
        if (!product) continue;
        await tx`
          insert into stock_movements (shop_id, product_id, delta, stock_after, member_id, reason)
          values (1, ${product.id}, ${quantity}, ${product.stock}, ${memberId}, 'Stock de départ (preview)')`;
      }
      console.log("Stock de départ ajouté.");
    }

    // Again on each build once the comptoir has no open contract (delivered or deleted).
    const [{ openContracts }] = await tx`
      select count(*)::int as "openContracts" from contracts where shop_id = 1 and delivered_at is null`;
    if (openContracts === 0) {
      const [contract] = await tx`
        insert into contracts (shop_id, name, client, due_on, price, member_id)
        values (1, ${CONTRACT.name}, ${CONTRACT.client}, (now() + interval '5 days')::date, ${CONTRACT.price}, ${memberId})
        returning id`;
      for (const [product, quantity, others = []] of CONTRACT.lines) {
        const [line] = await tx`
          insert into contract_lines (contract_id, product_id, quantity)
          select ${contract.id}, id, ${quantity} from products where shop_id = 1 and name = ${product}
          returning id`;
        for (const other of others) {
          if (!line) break;
          await tx`
            insert into contract_line_alternatives (line_id, product_id)
            select ${line.id}, id from products where shop_id = 1 and name = ${other}`;
        }
      }
      console.log("Contrat d'exemple ajouté.");
    }

    // Again on each build once the comptoir has no recipe (all deleted).
    const [{ recipes }] = await tx`select count(*)::int as recipes from recipes where shop_id = 1`;
    if (recipes === 0) {
      const [recipe] = await tx`
        insert into recipes (shop_id, member_id) values (1, ${memberId}) returning id`;
      for (const [output, lines] of [[false, RECIPE.inputs], [true, RECIPE.outputs]]) {
        for (const [product, quantity] of lines) {
          await tx`
            insert into recipe_lines (recipe_id, product_id, quantity, output)
            select ${recipe.id}, id, ${quantity}, ${output} from products where shop_id = 1 and name = ${product}`;
        }
      }
      console.log("Recette d'exemple ajoutée.");
    }

    // Again on each build once every sample waiting for the till has been settled or cancelled.
    const [{ waiting }] = await tx`
      select count(*)::int as waiting from transactions
      where notes = ${SAMPLE_NOTE} and till_pending and cancelled_at is null`;
    if (waiting === 0) {
      // Each entry at its own instant; the lines of one entry share theirs.
      // Mirrors recordTransaction and moveStock (app/[boutique]/achat-vente/actions.ts,
      // lib/stock.ts): follow them if they change.
      for (const [i, [kind, counterparty, pending, lines]] of SAMPLES.entries()) {
        const at = sql`now() - ${`${(SAMPLES.length - i) * 7} minutes`}::interval`;
        for (const [name, quantity, amount] of lines) {
          const delta = kind === "rachat" ? quantity : -quantity;
          const [product] = await tx`
            update products set stock = stock + ${delta}
            where shop_id = 1 and name = ${name} and stock + ${delta} >= 0 returning id, stock`;
          if (!product) continue;
          const [line] = await tx`
            insert into transactions (shop_id, kind, product_id, label, quantity, amount, counterparty, notes, till_pending, member_id, created_at)
            values (1, ${kind}, ${product.id}, ${name}, ${quantity}, ${amount}, ${counterparty}, ${SAMPLE_NOTE}, ${pending}, ${memberId}, ${at})
            returning id`;
          await tx`
            insert into stock_movements (shop_id, product_id, delta, stock_after, member_id, reason, transaction_id, created_at)
            values (1, ${product.id}, ${delta}, ${product.stock}, ${memberId},
              ${`${kind === "rachat" ? "Achat" : "Vente"} · ${counterparty}`}, ${line.id}, ${at})`;
        }
      }
      console.log("Achats et ventes groupés d'exemple ajoutés.");
    }

    // Privileged groups of the comptoir, both with a price on the leather, to
    // try a purchase at each group's price. Again once a group was removed.
    for (const [group, price] of PRIVILEGED) {
      const [made] = await tx`
        insert into privileged_groups (shop_id, name)
        select 1, ${group}
        where not exists (select 1 from privileged_groups where shop_id = 1 and name = ${group})
        returning id`;
      if (!made) continue;
      await tx`
        insert into privileged_prices (product_id, group_id, buy_price)
        select id, ${made.id}, ${price} from products where shop_id = 1 and name = 'Cuir'`;
      console.log(`Clients privilégiés « ${group} » ajoutés, avec un prix pour le cuir.`);
    }

    // The comptoir's « Composants alchimiques » (migration 0016) with a
    // merchandise in it, again once it was emptied; nothing if it was deleted.
    const [alchemy] = await tx`
      select c.id from product_categories c
      where c.shop_id = 1 and c.name = 'Composants alchimiques'
        and not exists (select 1 from products p where p.category_id = c.id)`;
    if (alchemy) {
      await tx`
        insert into products (shop_id, name, category_id, unit, stock, buy_price, sell_price)
        values (1, 'Oeil de smilodon', ${alchemy.id}, 'œil', 3, 4, 7)
        on conflict (shop_id, name) do update set category_id = excluded.category_id`;
      console.log("Oeil de smilodon rangé dans les Composants alchimiques.");
    }

    // A second shop, to see shops side by side: Aela is gérante of both, so
    // she chooses between them; Lomone, super admin, enters both.
    const [tavern] = await tx`
      insert into shops (name, slug) values (${TAVERN.name}, ${TAVERN.slug})
      on conflict (slug) do nothing
      returning id`;
    if (tavern) {
      await tx`
        insert into shop_members (shop_id, member_id, role)
        select ${tavern.id}, id, 'gerant' from members where username = ${SECOND_GERANT.username}`;
      for (const name of TAVERN.categories) {
        await tx`insert into product_categories (shop_id, name) values (${tavern.id}, ${name})`;
      }
      for (const [name, category, stock, sell] of TAVERN.products) {
        await tx`
          insert into products (shop_id, name, category_id, stock, sell_price)
          select ${tavern.id}, ${name}, id, ${stock}, ${sell} from product_categories
          where shop_id = ${tavern.id} and name = ${category}`;
      }
      const [{ id: aela }] = await tx`select id from members where username = ${SECOND_GERANT.username}`;
      await tx`
        insert into announcements (shop_id, title, body, pin, member_id)
        values (${tavern.id}, ${TAVERN.announcement.title}, ${TAVERN.announcement.body}, 'viande', ${aela})`;
      console.log("Boutique d'exemple « La Taverne du Port » créée.");
    }

    // An employé and a deactivated account in the comptoir's Membres, to try
    // « Désactiver » and « Réactiver » (both reversible, so kept as they are).
    for (const [username, name, role] of [
      ["faendal", "Faendal", "employe"],
      ["sven", "Sven", "desactive"],
    ]) {
      const [added] = await tx`
        insert into members (username, name, password_hash)
        values (${username}, ${name}, ${GERANT.passwordHash})
        on conflict (username) do nothing
        returning id`;
      if (added) {
        await tx`insert into shop_members (shop_id, member_id, role) values (1, ${added.id}, ${role})`;
        console.log(`Compte ${name} ajouté au comptoir.`);
      }
    }

    // An employé invitation link of the comptoir waiting in Membres, to try
    // « Entrer avec Discord ». Again on each build once it has been taken.
    const [{ invitations }] = await tx`
      select count(*)::int as invitations from shop_invitations
      where shop_id = 1 and role = 'employe' and used_at is null`;
    if (invitations === 0) {
      await tx`
        insert into shop_invitations (token, shop_id, created_by, role)
        values (${randomBytes(24).toString("base64url")}, 1, ${memberId}, 'employe')`;
      console.log("Lien d'invitation d'employé ajouté.");
    }

    // Again on each build once both have been settled or cancelled. Mirrors recordCashLine (lib/transactions.ts).
    // The shop is named: the preview database, shared with other branches, may have lost shop_id's default.
    const [{ cashWaiting }] = await tx`
      select count(*)::int as "cashWaiting" from transactions
      where notes = ${CASH_NOTE} and till_pending and cancelled_at is null`;
    if (cashWaiting === 0) {
      for (const [kind, label, amount, counterparty] of CASH_SAMPLES) {
        await tx`
          insert into transactions (shop_id, kind, product_id, label, quantity, amount, counterparty, notes, till_pending, member_id)
          values (1, ${kind}, null, ${label}, 1, ${amount}, ${counterparty}, ${CASH_NOTE}, true, ${memberId})`;
      }
      console.log("Mouvements de caisse pas encore en caisse ajoutés.");
    }

    const [bordeciel] = await tx`select id from shop_maps where shop_id = 1 and builtin = 'bordeciel'`;
    const [{ points, places }] = await tx`
      select count(*)::int as points, count(place)::int as places from map_points where map_id = ${bordeciel?.id ?? 0}`;
    const examples = [...(points === 0 ? MAP_POINTS : []), ...(places === 0 ? MAP_PLACES : [])];
    if (bordeciel && examples.length > 0) {
      for (const [name, creature, x, y, quantity = null, place = null] of examples) {
        await tx`
          insert into map_points (shop_id, map_id, name, creature_id, quantity, place, x, y, member_id)
          values (1, ${bordeciel.id}, ${name},
            (select id from map_creatures where shop_id = 1 and name = ${creature}), ${quantity}, ${place}, ${x}, ${y}, ${memberId})`;
      }
      console.log("Points d'exemple posés sur la carte de Bordeciel.");
    }
    await addDwellersSample(tx, false, memberId);

    await addWeekEndSample(tx);
    await addTitleSample(tx, false);
    await addAliasSample(tx, false);
    await addSongsSample(tx);
    await addDiscordSample(tx);

    // Last, so that the stock above starts from a database where none ever moved.
    await addShareSample(tx);
    await addContractShareSample(tx);
    await addDeliveredContractsSample(tx);
    await addRegularizationSample(tx);
    await addArrowsSample(tx);
    await addLotPricesSample(tx);
    await addStockTargetsSample(tx);
    await addSearchContactSample(tx);
  });
} finally {
  await sql.end();
}
