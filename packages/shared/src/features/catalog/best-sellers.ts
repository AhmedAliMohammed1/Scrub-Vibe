import type { Product } from "./types";

/** Product id to sales rank: 1 sells the most, and products that tie share a rank. */
export type SalesRanks = ReadonlyMap<string, number>;

/** Best sellers first. Ties and unsold products keep the order they arrived in. */
export function orderByBestSellers(products: Product[], ranks: SalesRanks) {
  const rank = (product: Product) => ranks.get(product.id) ?? Number.MAX_SAFE_INTEGER;
  return products.toSorted((a, b) => rank(a) - rank(b));
}
