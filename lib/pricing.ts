import type { Product } from "@/lib/db/schema";

type Prices = Pick<
  Product,
  "buyPrice" | "buyQty" | "sellPrice" | "sellQty" | "bulkMin" | "bulkPrice" | "bulkQty"
>;

const number = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 });

export function formatNumber(n: number) {
  return number.format(n);
}

// Two decimals, or two significant digits for a price under a hundredth of a
// septim, so that a price for a big lot never reads as 0.
const money = new Intl.NumberFormat("fr-FR", {
  maximumFractionDigits: 2,
  maximumSignificantDigits: 2,
  roundingPriority: "morePrecision",
} as Intl.NumberFormatOptions);

/** "1 septim", "12 septims", "+4 septims", "0,19 septim". */
export function septims(n: number, { signed = false } = {}) {
  const sign = signed && n > 0 ? "+" : n < 0 ? "−" : "";
  const abs = Math.abs(n);
  return `${sign}${money.format(abs)} septim${abs >= 2 ? "s" : ""}`;
}

/** A price for `qty` units as the price of one: 15 septims for 80 is "0,19 septim". */
export function perUnit(price: number, qty: number) {
  return septims(price / qty);
}

/** "2 septims / unité", "0,19 septim / unité" for 15 septims for 80. */
export function rate(price: number, qty: number) {
  return `${perUnit(price, qty)} / unité`;
}

function gcd(a: number, b: number): number {
  return b === 0 ? a : gcd(b, a % b);
}

function lcm(a: number, b: number) {
  return (a * b) / gcd(a, b);
}

export type Total = { value: number; complete: boolean };

function total(price: number, per: number, quantity: number): Total {
  return { value: (quantity * price) / per, complete: quantity % per === 0 };
}

function isBulk(p: Prices, quantity: number) {
  return p.bulkMin != null && p.bulkPrice != null && quantity >= p.bulkMin;
}

/** `privileged`: the seller's privileged group's name, when its own price applied. */
type Rate = { price: number; qty: number; bulk: boolean; privileged: string | null };

/** A privileged group's buyback price, for the product's buyQty units. */
export type PrivilegedRate = { name: string; price: number };

/**
 * The rate a sale or a buyback of `quantity` units is priced at, or null
 * without a tariff: wholesale from its threshold on a sale, the seller's
 * privileged group's own price on a buyback when it has one.
 */
export function appliedRate(
  p: Prices,
  kind: "vente" | "rachat",
  quantity: number,
  { privileged = null }: { privileged?: PrivilegedRate | null } = {},
): Rate | null {
  if (kind === "vente") {
    if (isBulk(p, quantity)) return { price: p.bulkPrice!, qty: p.bulkQty, bulk: true, privileged: null };
    return p.sellPrice == null ? null : { price: p.sellPrice, qty: p.sellQty, bulk: false, privileged: null };
  }
  if (privileged) return { price: privileged.price, qty: p.buyQty, bulk: false, privileged: privileged.name };
  return p.buyPrice == null ? null : { price: p.buyPrice, qty: p.buyQty, bulk: false, privileged: null };
}

/** What the shop pays a seller. */
export function buyTotal(
  p: Prices,
  quantity: number,
  { privileged = null }: { privileged?: PrivilegedRate | null } = {},
): Total | null {
  const r = appliedRate(p, "rachat", quantity, { privileged });
  return r && total(r.price, r.qty, quantity);
}

export function sellTotal(p: Prices, quantity: number): (Total & { bulk: boolean }) | null {
  const r = appliedRate(p, "vente", quantity);
  return r && { ...total(r.price, r.qty, quantity), bulk: r.bulk };
}

/**
 * What merchandises would sell for at the shop's prices, each line rounded as
 * a sale rounds it; `unpriced` counts the lines without a sell price (no
 * `product`: one no longer sold). Pure.
 */
export function saleValue(lines: { product: Prices | undefined; quantity: number }[]) {
  let value = 0;
  let unpriced = 0;
  for (const { product, quantity } of lines) {
    const sold = product && sellTotal(product, quantity);
    if (sold) value += Math.round(sold.value);
    else unpriced += 1;
  }
  return { value, unpriced };
}

/** The smallest quantity that makes whole lots on both sides, or the wholesale threshold. */
export function referenceQuantity(p: Prices) {
  if (p.bulkMin != null && p.bulkPrice != null) return p.bulkMin;
  return lcm(p.buyQty, p.sellQty);
}

/** Gross margin when buying then reselling `quantity` units. */
export function margin(p: Prices, quantity: number) {
  const buy = buyTotal(p, quantity);
  const sell = sellTotal(p, quantity);
  if (!buy || !sell) return null;
  return sell.value - buy.value;
}

type Hide = Pick<Product, "buyPrice" | "hidesPerBatch" | "leatherPerBatch">;

/** A price for `qty` units brought to one unit, to compare prices set for different lots. */
export function unitPrice(price: number | null, qty: number) {
  return price == null ? null : price / qty;
}

/** Margin of one batch of hides turned into leather and sold to the blacksmith. */
export function batchMargin(p: Hide, blacksmithPrice: number) {
  if (p.buyPrice == null || !p.hidesPerBatch || !p.leatherPerBatch) return null;
  return p.leatherPerBatch * blacksmithPrice - p.hidesPerBatch * p.buyPrice;
}

/**
 * A merchandise's gross margin as its sheet gives it: a hide's per batch
 * turned into leather for the blacksmith, any other's over its reference
 * quantity (`units`). Null without the prices it needs.
 */
export function productMargin(
  p: Prices & Hide & { hides: boolean },
  blacksmithPrice: number,
): { value: number; units: number | null } | null {
  if (p.hides) {
    const value = batchMargin(p, blacksmithPrice);
    return value == null ? null : { value, units: null };
  }
  const units = referenceQuantity(p);
  const value = margin(p, units);
  return value == null ? null : { value, units };
}

/** French plural of a unit: pièce → pièces, peau → peaux, lot → lots. */
export function plural(unit: string, n: number) {
  if (Math.abs(n) < 2 || /[sxz]$/.test(unit)) return unit;
  if (/(au|eau|eu)$/.test(unit)) return `${unit}x`;
  return `${unit}s`;
}

/**
 * The price of each stocked merchandise of a purchase or a sale, for a
 * contact's offers: its lines added together, then reduced ("6 septims for
 * 2" is "3 septims for 1"). Pure.
 */
export function offerPrices(lines: { productId: number | null; quantity: number; amount: number }[]) {
  const totals = new Map<number, { amount: number; quantity: number }>();
  for (const { productId, quantity, amount } of lines) {
    if (productId == null) continue;
    const total = totals.get(productId) ?? { amount: 0, quantity: 0 };
    totals.set(productId, { amount: total.amount + amount, quantity: total.quantity + quantity });
  }
  return new Map(
    [...totals].map(([productId, { amount, quantity }]) => {
      const d = gcd(amount, quantity);
      return [productId, { price: amount / d, qty: quantity / d }];
    }),
  );
}

/**
 * A contract's price shared among the lines of the sale that delivers it, in
 * whole septims adding up to `price`: by what each line would sell for at the
 * shop's prices (`value`), or by quantity when a line has no sell price.
 * The rounding leftovers go to the largest remainders.
 */
export function splitPrice(price: number, lines: { quantity: number; value: number | null }[]) {
  if (lines.length === 0) return [];
  const byValue = lines.every((l) => l.value != null && l.value > 0);
  const weights = lines.map((l) => (byValue ? l.value! : l.quantity));
  const total = weights.reduce((sum, w) => sum + w, 0);
  const exact = weights.map((w) => (price * w) / total);
  const amounts = exact.map(Math.floor);
  let left = price - amounts.reduce((sum, a) => sum + a, 0);
  const order = exact.map((e, i) => ({ i, rest: e - Math.floor(e) })).sort((a, b) => b.rest - a.rest || a.i - b.i);
  for (const { i } of order) {
    if (left <= 0) break;
    amounts[i] += 1;
    left -= 1;
  }
  return amounts;
}
