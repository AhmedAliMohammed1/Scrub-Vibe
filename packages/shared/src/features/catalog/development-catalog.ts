import { demoProducts } from "./demo-catalog";
import type { CatalogRepository } from "./repository";

export class DevelopmentCatalog implements CatalogRepository {
  async featured() {
    return demoProducts;
  }

  /** The demo shop has sold nothing. */
  async salesRanks() {
    return new Map<string, number>();
  }

  async bySlug(slug: string) {
    return demoProducts.find((product) => product.slug === slug) ?? null;
  }
}
