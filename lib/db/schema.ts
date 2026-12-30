import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  customType,
  date,
  doublePrecision,
  index,
  integer,
  pgEnum,
  pgTable,
  primaryKey,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

// Every table enables row-level security without any policy: Supabase's public
// Data API (anon and authenticated roles) then sees nothing, while the app,
// connected as the tables' owner, is not restricted. A new table must call
// .enableRLS() too; CI checks it (scripts/check-rls.mjs).

export const memberRole = pgEnum("member_role", ["gerant", "employe", "desactive"]);

/**
 * A shop hosted by the app, such as "Le Comptoir Des Chasseurs": its own
 * merchandises, register, board and suppliers, and its own members.
 */
export const shops = pgTable(
  "shops",
  {
    id: serial("id").primaryKey(),
    name: text("name").notNull(),
    // Its address in the app: /<slug>/…
    slug: text("slug").notNull(),
    // A shop opened from Mes boutiques is offered to its gérants to set it up
    // (till, then stock) until they import its stock or skip it.
    setupPending: boolean("setup_pending").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("shops_slug_idx").on(t.slug)],
).enableRLS();

export type Shop = typeof shops.$inferSelect;

/** Raw bytes (Postgres bytea), read and written as a Buffer. */
const bytea = customType<{ data: Buffer; driverData: Buffer }>({ dataType: () => "bytea" });

/**
 * The image a gérant uploaded in the shop's Réglages: its logo in the menu
 * and the icon of the browser tab on its pages. A shop without one shows the
 * app's own (public/icon.svg). Kept apart from shops so reading a shop doesn't
 * load the image.
 */
export const shopLogos = pgTable("shop_logos", {
  shopId: integer("shop_id")
    .primaryKey()
    .references(() => shops.id),
  contentType: text("content_type").notNull(),
  data: bytea("data").notNull(),
  // Changes with each upload: the image's address carries it, so browsers can cache it for good.
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}).enableRLS();

/**
 * A link the super admin gives someone to become gérant of a shop made for
 * them: /invitation/<token>, used once.
 */
export const shopInvitations = pgTable(
  "shop_invitations",
  {
    id: serial("id").primaryKey(),
    token: text("token").notNull(),
    shopId: integer("shop_id")
      .notNull()
      .references(() => shops.id),
    createdBy: integer("created_by")
      .notNull()
      .references(() => members.id),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    usedAt: timestamp("used_at", { withTimezone: true }),
    usedBy: integer("used_by").references(() => members.id),
    // What the link makes of whoever takes it: gérant of a new shop (from the
    // super admin), or employé (from a gérant of the shop).
    role: memberRole("role").notNull().default("gerant"),
    // The name the gérant gave the person invited: the name of the account
    // the link creates (when it creates one).
    name: text("name"),
  },
  (t) => [uniqueIndex("shop_invitations_token_idx").on(t.token)],
).enableRLS();

/** Every shop's data belongs to one shop, which every write names. */
function shopColumn() {
  return integer("shop_id")
    .notNull()
    .references(() => shops.id);
}

export const members = pgTable(
  "members",
  {
    id: serial("id").primaryKey(),
    // Sign-in name, stored in lower case.
    username: text("username").notNull(),
    // Name shown in the registers (RP name).
    name: text("name").notNull(),
    passwordHash: text("password_hash").notNull(),
    // The comptoir's owner: always a gérant, and nobody else can change their
    // account (name, role, password).
    superAdmin: boolean("super_admin").notNull().default(false),
    // The Discord account linked by the member or the super admin, to sign in with it.
    discordId: text("discord_id"),
    // Its Discord name, as of the last link or Discord sign-in; null when the
    // super admin gave the id alone and nobody signed in with it since.
    discordName: text("discord_name"),
    // Its Discord username, lower case: kept when Discord is linked, or set
    // alone by the super admin, in which case the first Discord sign-in with
    // this username links that Discord to the account.
    discordUsername: text("discord_username"),
    // Bumped each time the account's Discord changes: it is part of the
    // session stamp, so every session opened before the change closes, even
    // when the account comes back to an earlier Discord state.
    sessionEpoch: integer("session_epoch").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("members_username_idx").on(t.username),
    // A Discord account opens one member's account only.
    uniqueIndex("members_discord_id_idx").on(t.discordId),
    // One account at most awaits a Discord username.
    uniqueIndex("members_discord_username_waiting_idx").on(t.discordUsername).where(sql`${t.discordId} is null`),
  ],
).enableRLS();

export type Member = typeof members.$inferSelect;
export type MemberRole = (typeof memberRole.enumValues)[number];

/**
 * A rank a shop's gérants name and give to its members ("Flèche d'argent"),
 * apart from the role, which alone sets what a member may do. Highest first
 * by `position`.
 */
export const memberTitles = pgTable(
  "member_titles",
  {
    id: serial("id").primaryKey(),
    shopId: integer("shop_id")
      .notNull()
      .references(() => shops.id),
    name: text("name").notNull(),
    // Its badge's colour, a key of TITLE_COLORS (lib/title-colors.ts); none: plain.
    color: text("color"),
    position: integer("position").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("member_titles_shop_name_idx").on(t.shopId, t.name)],
).enableRLS();

/** Who may enter a shop, and as what. One account can belong to several shops. */
export const shopMembers = pgTable(
  "shop_members",
  {
    shopId: integer("shop_id")
      .notNull()
      .references(() => shops.id),
    memberId: integer("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    role: memberRole("role").notNull().default("employe"),
    // Their rank in this shop, if a gérant gave them one; gone with the title.
    titleId: integer("title_id").references(() => memberTitles.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.shopId, t.memberId] }),
    index("shop_members_member_idx").on(t.memberId),
  ],
).enableRLS();

/**
 * A shop's own category of merchandise, which its gérants rename, add,
 * reorder and delete. `hides` marks the category of hides: their merchandises turn into
 * leather by batches and show their batches on the Marchandises page. `meat`
 * marks the category of meats, counted apart on the Marchandises page.
 */
export const productCategories = pgTable(
  "product_categories",
  {
    id: serial("id").primaryKey(),
    shopId: shopColumn(),
    name: text("name").notNull(),
    hides: boolean("hides").notNull().default(false),
    meat: boolean("meat").notNull().default(false),
    // Its place among the shop's categories, set by a gérant; ties (the
    // categories of before) go by creation.
    position: integer("position").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("product_categories_shop_name_idx").on(t.shopId, t.name)],
).enableRLS();

export type Category = typeof productCategories.$inferSelect;

/**
 * A merchandise of the comptoir: its price grid and its stock.
 * Prices are in septims for a given number of units, e.g. "1 septim / 4 unités"
 * is buyPrice = 1, buyQty = 4.
 */
export const products = pgTable(
  "products",
  {
    id: serial("id").primaryKey(),
    shopId: shopColumn(),
    name: text("name").notNull(),
    categoryId: integer("category_id")
      .notNull()
      .references(() => productCategories.id),
    // The leather the hides turn into: the blacksmith buys it (the hides'
    // margin), and the Inventaire counts it apart.
    leather: boolean("leather").notNull().default(false),
    unit: text("unit").notNull().default("pièce"),
    stock: integer("stock").notNull().default(0),
    buyPrice: integer("buy_price"),
    buyQty: integer("buy_qty").notNull().default(1),
    sellPrice: integer("sell_price"),
    sellQty: integer("sell_qty").notNull().default(1),
    // Wholesale: from bulkMin units, bulkPrice septims per bulkQty units.
    bulkMin: integer("bulk_min"),
    bulkPrice: integer("bulk_price"),
    bulkQty: integer("bulk_qty").notNull().default(1),
    // Hides only: hidesPerBatch hides give leatherPerBatch leathers.
    hidesPerBatch: integer("hides_per_batch"),
    leatherPerBatch: integer("leather_per_batch"),
    archived: boolean("archived").notNull().default(false),
    // Goods members help themselves to, such as the hunters' arrows: their
    // sales, buybacks and movements are written as any other, but count in
    // no member's activity nor in their shares on Membres.
    outsideActivity: boolean("outside_activity").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("products_shop_name_idx").on(t.shopId, t.name),
    check("products_stock_positive", sql`${t.stock} >= 0`),
    check(
      "products_quantities_positive",
      sql`${t.buyQty} > 0 and ${t.sellQty} > 0 and ${t.bulkQty} > 0`,
    ),
  ],
).enableRLS();

/**
 * A group of sellers a shop buys back from at its own prices, such as the
 * citizens of Estemarche. A shop may have none, one or several.
 */
export const privilegedGroups = pgTable(
  "privileged_groups",
  {
    id: serial("id").primaryKey(),
    shopId: integer("shop_id")
      .notNull()
      .references(() => shops.id),
    // As the shop calls them, plural: "Citoyens d'Estemarche".
    name: text("name").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("privileged_groups_shop_name_idx").on(t.shopId, t.name)],
).enableRLS();

export type PrivilegedGroup = typeof privilegedGroups.$inferSelect;

/**
 * A group's buyback price for a merchandise, for the merchandise's buyQty
 * units. Without a row, the group gets the usual buyPrice.
 */
export const privilegedPrices = pgTable(
  "privileged_prices",
  {
    productId: integer("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    groupId: integer("group_id")
      .notNull()
      .references(() => privilegedGroups.id, { onDelete: "cascade" }),
    buyPrice: integer("buy_price").notNull(),
  },
  (t) => [primaryKey({ columns: [t.productId, t.groupId] }), index("privileged_prices_group_idx").on(t.groupId)],
).enableRLS();

export const stockMovements = pgTable("stock_movements", {
  id: serial("id").primaryKey(),
  shopId: shopColumn(),
  productId: integer("product_id")
    .notNull()
    .references(() => products.id),
  delta: integer("delta").notNull(),
  stockAfter: integer("stock_after").notNull(),
  memberId: integer("member_id")
    .notNull()
    .references(() => members.id),
  reason: text("reason").notNull(),
  // The register line that moved the stock (a sale, a buyback or its
  // cancellation). Null for a movement made by hand on the Inventaire.
  transactionId: integer("transaction_id").references(() => transactions.id),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  // A movement by hand cancelled by its author or a gérant: it no longer
  // counts, and its units went back. Null while it counts.
  cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
  cancelledBy: integer("cancelled_by").references(() => members.id),
  // Who last changed its quantity, by hand, after it was written.
  editedAt: timestamp("edited_at", { withTimezone: true }),
  editedBy: integer("edited_by").references(() => members.id),
  // The fabrication that took (its resources) or laid (its products) these
  // units. Not a movement by hand: it changes with its fabrication only.
  fabricationId: integer("fabrication_id").references(() => fabrications.id),
  // The contract whose merchandises a member took out to deliver them. Not a
  // movement by hand: put back with the contract, or taken over by the sale
  // that delivers it (`transactionId`). No foreign key, as on transactions: a
  // deleted contract leaves an id that matches nothing.
  contractId: integer("contract_id"),
  // A stock regularization: the stock set right against the chest (Régulariser
  // le stock, or a movement by hand marked so). It counts for no member in
  // their share of the stock-ins.
  regularization: boolean("regularization").notNull().default(false),
}, (t) => [index("stock_movements_contract_idx").on(t.contractId)]).enableRLS();

/**
 * A name the game shows for a merchandise, such as "Deer Pelt" for "Biche",
 * remembered when a gérant ties it to the merchandise while counting a chest
 * from screenshots. `name` is normalized (lib/game-count.ts, normalizeName).
 */
export const productAliases = pgTable(
  "product_aliases",
  {
    shopId: shopColumn(),
    name: text("name").notNull(),
    productId: integer("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.shopId, t.name] }), index("product_aliases_product_idx").on(t.productId)],
).enableRLS();

/**
 * A merchandise a member left unticked the last time they deposited it from
 * their inventory screenshots: their next deposit leaves it unticked too.
 */
export const depositSkips = pgTable(
  "deposit_skips",
  {
    memberId: integer("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    productId: integer("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.memberId, t.productId] }), index("deposit_skips_product_idx").on(t.productId)],
).enableRLS();

/** A shop's numbers, such as the price the blacksmith pays for a leather. */
export const settings = pgTable(
  "settings",
  {
    key: text("key").notNull(),
    shopId: shopColumn(),
    value: integer("value").notNull(),
  },
  (t) => [primaryKey({ columns: [t.shopId, t.key] })],
).enableRLS();

export type Product = typeof products.$inferSelect;

export const transactionKind = pgEnum("transaction_kind", ["vente", "rachat", "entree", "sortie"]);

/**
 * A line of the register. A sale brings money into the till, a buyback takes
 * money out. When it names a product, its stock moves with it. "entree" and
 * "sortie" move money alone (wages, the gérant's deposits...): no product,
 * quantity 1, the label holds the reason.
 */
export const transactions = pgTable(
  "transactions",
  {
    id: serial("id").primaryKey(),
    shopId: shopColumn(),
    kind: transactionKind("kind").notNull(),
    productId: integer("product_id").references(() => products.id),
    // Product name at the time, or free text ("Salaires", ...).
    label: text("label").notNull(),
    quantity: integer("quantity").notNull(),
    amount: integer("amount").notNull(),
    counterparty: text("counterparty"),
    notes: text("notes"),
    // A sale or buyback whose septims the member has not yet put in or taken
    // from the till: it does not count in the till until then.
    tillPending: boolean("till_pending").notNull().default(false),
    // A purchase line whose merchandise the member asked to be reminded to put
    // in the chest. Only a reminder: its stock moved when it was written.
    stockReminder: boolean("stock_reminder").notNull().default(false),
    memberId: integer("member_id")
      .notNull()
      .references(() => members.id),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    cancelledBy: integer("cancelled_by").references(() => members.id),
    // The last time its septims were changed after it was written, and by whom.
    editedAt: timestamp("edited_at", { withTimezone: true }),
    editedBy: integer("edited_by").references(() => members.id),
    // The contract whose delivery wrote it, on every line of that sale. It
    // stays after the delivery is undone, so the old sale cannot be counted
    // again once the contract is open or delivered by another sale. No
    // foreign key: contracts already points here (`deliveryLineId`), and the
    // prod copy (scripts/preview/copy-prod.mjs) needs tables without loops;
    // a deleted contract leaves an id that matches nothing.
    contractId: integer("contract_id"),
  },
  (t) => [
    index("transactions_shop_created_at_idx").on(t.shopId, t.createdAt),
    check("transactions_quantity_positive", sql`${t.quantity} > 0`),
    check("transactions_amount_positive", sql`${t.amount} >= 0`),
  ],
).enableRLS();

export type Transaction = typeof transactions.$inferSelect;
export type TransactionKind = (typeof transactionKind.enumValues)[number];

export const announcementPin = pgEnum("announcement_pin", ["couteau", "hache", "viande"]);

/** A parchment pinned on the comptoir's board, for every member to read. */
export const announcements = pgTable(
  "announcements",
  {
    id: serial("id").primaryKey(),
    shopId: shopColumn(),
    title: text("title").notNull(),
    body: text("body").notNull(),
    // What holds the parchment on the board.
    pin: announcementPin("pin").notNull().default("couteau"),
    // Every member of the shop may edit it, not only its author and the gérants.
    editableByAll: boolean("editable_by_all").notNull().default(false),
    memberId: integer("member_id")
      .notNull()
      .references(() => members.id),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("announcements_shop_created_at_idx").on(t.shopId, t.createdAt)],
).enableRLS();

export type Announcement = typeof announcements.$inferSelect;
export type AnnouncementPin = (typeof announcementPin.enumValues)[number];

/**
 * A contact of the shop, supplier and/or customer: where to find them, what
 * they sell us and what they buy from us (their offers). Still named
 * "suppliers" in the database.
 */
export const suppliers = pgTable(
  "suppliers",
  {
    id: serial("id").primaryKey(),
    shopId: shopColumn(),
    name: text("name").notNull(),
    // Where to find them ("Vendeaume").
    place: text("place").notNull().default(""),
    // Free note, such as who they represent.
    notes: text("notes").notNull().default(""),
    // Created by a purchase or a sale under a name no contact had.
    fromTransaction: boolean("from_transaction").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("suppliers_shop_name_idx").on(t.shopId, t.name)],
).enableRLS();

/** Which way an offer goes: the contact sells it to us, or buys it from us. */
export const offerSide = pgEnum("offer_side", ["sells", "buys"]);

/**
 * A merchandise a contact sells us or buys from us: price septims for qty
 * units. One side per merchandise and contact.
 */
export const supplierOffers = pgTable(
  "supplier_offers",
  {
    id: serial("id").primaryKey(),
    supplierId: integer("supplier_id")
      .notNull()
      .references(() => suppliers.id, { onDelete: "cascade" }),
    productId: integer("product_id")
      .notNull()
      .references(() => products.id),
    price: integer("price").notNull(),
    qty: integer("qty").notNull().default(1),
    side: offerSide("side").notNull().default("sells"),
  },
  (t) => [
    uniqueIndex("supplier_offers_supplier_product_idx").on(t.supplierId, t.productId),
    check("supplier_offers_price_positive", sql`${t.price} >= 0`),
    check("supplier_offers_qty_positive", sql`${t.qty} > 0`),
  ],
).enableRLS();

export type Supplier = typeof suppliers.$inferSelect;
export type SupplierOffer = typeof supplierOffers.$inferSelect;
export type OfferSide = (typeof offerSide.enumValues)[number];

/**
 * A gérant declared the end of the week: on a Sunday or the Monday after, it
 * moves when that week stops from Monday midnight (lib/weeks.ts); the latest
 * declared for a week wins. The register itself is untouched.
 */
export const weekEnds = pgTable(
  "week_ends",
  {
    id: serial("id").primaryKey(),
    shopId: shopColumn(),
    memberId: integer("member_id")
      .notNull()
      .references(() => members.id),
    declaredAt: timestamp("declared_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("week_ends_shop_declared_at_idx").on(t.shopId, t.declaredAt)],
).enableRLS();

/**
 * A contract the shop was asked to fill, such as "12 000 cuirs, 60 viandes de
 * worker et 60 peaux de loup" for the week: its lines say how much of each
 * merchandise, and the Contrats page sets them against the stock.
 */
export const contracts = pgTable(
  "contracts",
  {
    id: serial("id").primaryKey(),
    shopId: shopColumn(),
    name: text("name").notNull(),
    // Who asked for it ("Jarl de Vendeaume"), free text.
    client: text("client").notNull().default(""),
    // The day it is due, if any.
    dueOn: date("due_on", { mode: "string" }),
    memberId: integer("member_id")
      .notNull()
      .references(() => members.id),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    // When it was delivered. Since prices, delivering writes a sale of
    // its merchandises (`deliveryLineId`); contracts delivered before have none.
    deliveredAt: timestamp("delivered_at", { withTimezone: true }),
    // The septims the shop will be paid for it, if known.
    price: integer("price"),
    // The first line of the sale that delivered it: its septims wait for the
    // till until the shop is paid. Cancelling that sale undoes the delivery.
    deliveryLineId: integer("delivery_line_id").references(() => transactions.id),
    // Ticked by who writes it: every member delivers it, not only the gérants and its author.
    deliverableByAll: boolean("deliverable_by_all").notNull().default(false),
  },
  (t) => [
    index("contracts_shop_idx").on(t.shopId, t.deliveredAt),
    check("contracts_price_positive", sql`${t.price} >= 0`),
  ],
).enableRLS();

export type Contract = typeof contracts.$inferSelect;

/** How much of a merchandise a contract asks for. One line per merchandise and contract. */
export const contractLines = pgTable(
  "contract_lines",
  {
    id: serial("id").primaryKey(),
    contractId: integer("contract_id")
      .notNull()
      .references(() => contracts.id, { onDelete: "cascade" }),
    productId: integer("product_id")
      .notNull()
      .references(() => products.id),
    quantity: integer("quantity").notNull(),
  },
  (t) => [
    uniqueIndex("contract_lines_contract_product_idx").on(t.contractId, t.productId),
    check("contract_lines_quantity_positive", sql`${t.quantity} > 0`),
  ],
).enableRLS();

/**
 * Another merchandise a contract line takes as well as its own (« 1000
 * Smilodon ou Smilodon des Neiges »): any mix of them fills its quantity,
 * taken in order, the line's own first, then these by id. A merchandise
 * appears once in a whole contract (`lib/contracts.ts` checks it).
 */
export const contractLineAlternatives = pgTable(
  "contract_line_alternatives",
  {
    id: serial("id").primaryKey(),
    lineId: integer("line_id")
      .notNull()
      .references(() => contractLines.id, { onDelete: "cascade" }),
    productId: integer("product_id")
      .notNull()
      .references(() => products.id),
  },
  (t) => [uniqueIndex("contract_line_alternatives_line_product_idx").on(t.lineId, t.productId)],
).enableRLS();

/**
 * A line of the shop's « État des stocks » (Grand livre): the stock its
 * gérants want of some merchandises, added up (`stockTargetProducts`). Under
 * it, buy more; reached, buy no more.
 */
export const stockTargets = pgTable(
  "stock_targets",
  {
    id: serial("id").primaryKey(),
    shopId: shopColumn(),
    quantity: integer("quantity").notNull(),
  },
  (t) => [index("stock_targets_shop_idx").on(t.shopId), check("stock_targets_quantity_positive", sql`${t.quantity} > 0`)],
).enableRLS();

/**
 * A merchandise a line of the État des stocks counts, in order (`position`,
 * its first names the line). A merchandise is on one line of its shop at most
 * (`lib/stock-targets.ts` checks it).
 */
export const stockTargetProducts = pgTable(
  "stock_target_products",
  {
    id: serial("id").primaryKey(),
    targetId: integer("target_id")
      .notNull()
      .references(() => stockTargets.id, { onDelete: "cascade" }),
    productId: integer("product_id")
      .notNull()
      .references(() => products.id),
    position: integer("position").notNull(),
  },
  (t) => [uniqueIndex("stock_target_products_target_product_idx").on(t.targetId, t.productId)],
).enableRLS();

/**
 * A map of a shop (§ Carte): a named image its members put points on. Its
 * image is either uploaded by a member (`data`, kept apart from the points so
 * listing them doesn't load it) or one the app ships (`builtin`, a key of
 * BUILTIN_MAPS in lib/shop-map.ts, served from public/). Its size gives the
 * map its proportions.
 */
export const shopMaps = pgTable(
  "shop_maps",
  {
    id: serial("id").primaryKey(),
    shopId: shopColumn(),
    name: text("name").notNull().default("Carte"),
    builtin: text("builtin"),
    contentType: text("content_type"),
    data: bytea("data"),
    width: integer("width").notNull(),
    height: integer("height").notNull(),
    // Changes with each upload: the image's address carries it, so browsers can cache it for good.
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("shop_maps_shop_idx").on(t.shopId),
    check("shop_maps_has_image", sql`${t.builtin} is not null or ${t.data} is not null`),
  ],
).enableRLS();

/**
 * A creature of the shop's list, which its members manage: the points of its
 * maps are classed under one, shown by its emoji. Its group is one of
 * CREATURE_GROUPS (lib/creatures.ts).
 */
export const mapCreatures = pgTable(
  "map_creatures",
  {
    id: serial("id").primaryKey(),
    shopId: shopColumn(),
    name: text("name").notNull(),
    emoji: text("emoji").notNull(),
    group: text("group").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("map_creatures_shop_name_idx").on(t.shopId, sql`lower(${t.name})`),
    check("map_creatures_group_known", sql`${t.group} in ('Animaux', 'Monstres', 'Morts-vivants')`),
  ],
).enableRLS();

/**
 * A point on a map of the shop: a place a member noted, classed under a
 * creature of the shop with how many of them, or marking a kind of place (a
 * cave…), never both, and named (needed with neither). Its place is a
 * fraction of the image's width (x) and height (y), from its top left corner,
 * so it stays put when the image is uploaded again at another size.
 */
export const mapPoints = pgTable(
  "map_points",
  {
    id: serial("id").primaryKey(),
    shopId: shopColumn(),
    // The map it is on; it goes with its map.
    mapId: integer("map_id")
      .notNull()
      .references(() => shopMaps.id, { onDelete: "cascade" }),
    // Empty when the point is only classed under a creature, which then names it.
    name: text("name").notNull(),
    // None, or none any more once its creature is removed from the list.
    creatureId: integer("creature_id").references(() => mapCreatures.id, { onDelete: "set null" }),
    // How many of its creature are there, when someone counted them.
    quantity: integer("quantity"),
    // The kind of place it marks (a cave, a barrow…), a key of PLACES (lib/places.ts), or none.
    place: text("place"),
    notes: text("notes").notNull().default(""),
    x: doublePrecision("x").notNull(),
    y: doublePrecision("y").notNull(),
    memberId: integer("member_id")
      .notNull()
      .references(() => members.id),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("map_points_shop_idx").on(t.shopId),
    index("map_points_map_idx").on(t.mapId),
    index("map_points_creature_idx").on(t.creatureId),
    check("map_points_x_inside", sql`${t.x} >= 0 and ${t.x} <= 1`),
    check("map_points_y_inside", sql`${t.y} >= 0 and ${t.y} <= 1`),
    check("map_points_quantity_range", sql`${t.quantity} is null or ${t.quantity} between 1 and 999`),
  ],
).enableRLS();

export type MapPoint = typeof mapPoints.$inferSelect;

/**
 * A creature found in a place of the map (a cave, a barrow…), with how many
 * of them when someone counted them: the place lists its foes, one row per
 * creature, instead of a pin per creature around it.
 */
export const mapPointCreatures = pgTable(
  "map_point_creatures",
  {
    pointId: integer("point_id")
      .notNull()
      .references(() => mapPoints.id, { onDelete: "cascade" }),
    // Removed from the list, it leaves the places it was in.
    creatureId: integer("creature_id")
      .notNull()
      .references(() => mapCreatures.id, { onDelete: "cascade" }),
    quantity: integer("quantity"),
  },
  (t) => [
    primaryKey({ columns: [t.pointId, t.creatureId] }),
    index("map_point_creatures_creature_idx").on(t.creatureId),
    check("map_point_creatures_quantity_range", sql`${t.quantity} is null or ${t.quantity} between 1 and 999`),
  ],
).enableRLS();

/**
 * A member who changed or moved a point after its author put it there, with
 * when they last did: one row per member and point, so a point names its
 * latest contributors without keeping each change.
 */
export const mapPointContributions = pgTable(
  "map_point_contributions",
  {
    pointId: integer("point_id")
      .notNull()
      .references(() => mapPoints.id, { onDelete: "cascade" }),
    memberId: integer("member_id")
      .notNull()
      .references(() => members.id),
    changedAt: timestamp("changed_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.pointId, t.memberId] })],
).enableRLS();

/**
 * A recipe of the shop: merchandises it takes (its resources) and the ones
 * it makes (its products), for one fabrication. Every member writes them.
 * It has no name of its own: it goes by its first product.
 */
export const recipes = pgTable("recipes", {
  id: serial("id").primaryKey(),
  shopId: shopColumn(),
  memberId: integer("member_id")
    .notNull()
    .references(() => members.id),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}).enableRLS();

/** How much of a merchandise a recipe takes (`output` false) or makes (`output` true). */
export const recipeLines = pgTable(
  "recipe_lines",
  {
    id: serial("id").primaryKey(),
    recipeId: integer("recipe_id")
      .notNull()
      .references(() => recipes.id, { onDelete: "cascade" }),
    productId: integer("product_id")
      .notNull()
      .references(() => products.id),
    quantity: integer("quantity").notNull(),
    output: boolean("output").notNull(),
  },
  (t) => [
    uniqueIndex("recipe_lines_recipe_product_idx").on(t.recipeId, t.output, t.productId),
    check("recipe_lines_quantity_positive", sql`${t.quantity} > 0`),
  ],
).enableRLS();

/**
 * A recipe made `times` times by a member, in two steps: its resources left
 * the stock when it started; its products enter it when it is finished. In
 * between it is under way. Cancelling it while under way puts its resources
 * back. Its name and products are kept, so changing or deleting the recipe
 * leaves it as it was started.
 */
export const fabrications = pgTable(
  "fabrications",
  {
    id: serial("id").primaryKey(),
    shopId: shopColumn(),
    recipeId: integer("recipe_id").references(() => recipes.id, { onDelete: "set null" }),
    name: text("name").notNull(),
    times: integer("times").notNull(),
    memberId: integer("member_id")
      .notNull()
      .references(() => members.id),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
    finishedBy: integer("finished_by").references(() => members.id),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    cancelledBy: integer("cancelled_by").references(() => members.id),
  },
  (t) => [
    index("fabrications_shop_idx").on(t.shopId, t.finishedAt),
    check("fabrications_times_positive", sql`${t.times} > 0`),
  ],
).enableRLS();

/** The products a fabrication is to make, as its recipe said when it started (all its times). */
export const fabricationProducts = pgTable(
  "fabrication_products",
  {
    fabricationId: integer("fabrication_id")
      .notNull()
      .references(() => fabrications.id, { onDelete: "cascade" }),
    productId: integer("product_id")
      .notNull()
      .references(() => products.id),
    quantity: integer("quantity").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.fabricationId, t.productId] }),
    check("fabrication_products_quantity_positive", sql`${t.quantity} > 0`),
  ],
).enableRLS();

/**
 * A bard of Libreciel: someone who signed in with Discord on the bards' page
 * to send their songs. Apart from the shops' members: a bard enters no shop,
 * and a member is no bard until they sign in there.
 */
export const bards = pgTable(
  "bards",
  {
    id: serial("id").primaryKey(),
    discordId: text("discord_id").notNull(),
    // The name shown on Discord, refreshed at each sign-in.
    name: text("name").notNull(),
    // May send songs: held the bards' role on Discord, taken an invitation
    // link before they were removed (#668), or sent songs before sending
    // needed either.
    canSend: boolean("can_send").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("bards_discord_id_idx").on(t.discordId)],
).enableRLS();

export type Bard = typeof bards.$inferSelect;

/**
 * A song a bard sent to the bards' page. Its file is in Supabase Storage
 * (lib/song-storage.ts), at `path` in the songs' bucket.
 */
export const songs = pgTable(
  "songs",
  {
    id: serial("id").primaryKey(),
    bardId: integer("bard_id")
      .notNull()
      .references(() => bards.id),
    title: text("title").notNull(),
    artist: text("artist").notNull(),
    path: text("path").notNull(),
    // In bytes: all songs together stay under the free plan's storage.
    size: integer("size").notNull(),
    // Times listened to (lib/song-rules.mjs, listenCounts).
    plays: integer("plays").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("songs_path_idx").on(t.path), index("songs_bard_idx").on(t.bardId)],
).enableRLS();

export type Song = typeof songs.$inferSelect;
