import type { SalesRanks } from "./best-sellers";
import type { Product } from "./types";

export interface CatalogRepository {
  featured(): Promise<Product[]>;
  salesRanks(): Promise<SalesRanks>;
  bySlug(slug: string): Promise<Product | null>;
}
