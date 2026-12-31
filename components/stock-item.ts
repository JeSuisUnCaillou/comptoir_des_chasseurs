import type { StockItem } from "@/components/stock-board";
import { shopPath } from "@/lib/paths";
import { formatNumber, perUnit, plural, productMargin, septims, unitPrice } from "@/lib/pricing";
import type { CategorizedProduct } from "@/lib/products";

/** A price as a line shows it: the price of one unit. */
function shortPrice(price: number | null, qty: number) {
  return price == null ? null : perUnit(price, qty);
}

/** Keeps each number with its word, so a narrow column never breaks between them. */
function unbroken(text: string) {
  return text.replace(/(\d) /g, "$1\u00a0");
}

/** A merchandise's line and sheet: its stock and its prices, written once here for the browser. */
export function stockItem(p: CategorizedProduct, blacksmith: number, shop: string, edit: boolean): StockItem {
  const gross = productMargin(p, blacksmith);
  return {
    id: p.id,
    name: p.name,
    aliases: p.aliases,
    categoryId: p.categoryId,
    categoryName: p.categoryName,
    unit: p.unit,
    stock: p.stock,
    buy: shortPrice(p.buyPrice, p.buyQty),
    sell: shortPrice(p.sellPrice, p.sellQty),
    buyUnit: unitPrice(p.buyPrice, p.buyQty),
    sellUnit: unitPrice(p.sellPrice, p.sellQty),
    privileged: p.privileged.map((g) => ({ groupId: g.groupId, name: g.name, price: shortPrice(g.price, p.buyQty)! })),
    bulk:
      p.bulkMin != null && p.bulkPrice != null
        ? { min: formatNumber(p.bulkMin), price: unbroken(shortPrice(p.bulkPrice, p.bulkQty)!) }
        : null,
    transformation:
      p.hides && p.hidesPerBatch && p.leatherPerBatch
        ? `${p.hidesPerBatch} ${plural("peau", p.hidesPerBatch)} → ${p.leatherPerBatch} ${plural("cuir", p.leatherPerBatch)}`
        : null,
    margin:
      gross == null
        ? null
        : `${septims(gross.value, { signed: true })} ${gross.batch ? "par lot" : "/ unité"}`,
    page: shopPath(shop, `/inventaire/${p.id}`),
    edit: edit ? shopPath(shop, `/marchandises/${p.id}?depuis=inventaire`) : null,
  };
}
