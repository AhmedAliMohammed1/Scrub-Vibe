import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import {
  mapCatalogProduct,
  type CatalogProductRow,
} from "@/features/catalog/map-supabase-product";
import type { CatalogRepository } from "@/features/catalog/repository";
import type { Database } from "@/types/database";

const catalogSelect = `
  id,
  slug,
  gender,
  categories(slug, category_translations(locale, name)),
  base_price_minor,
  cod_deposit_minor,
  compare_at_price_minor,
  product_translations(locale, title, description),
  product_images(id, storage_path, alt_en, alt_ar, position, colour_code),
  product_options(
    code,
    position,
    product_option_values(id, code, label_en, label_ar, position, swatch_hex)
  ),
  product_variants(
    id,
    is_active,
    inventory(low_stock_threshold, on_hand, reserved),
    product_variant_values(option_value_id)
  )
`;

type ClientFactory = () => SupabaseClient<Database>;

export class SupabaseCatalog implements CatalogRepository {
  constructor(private readonly clientFactory: ClientFactory) {}

  private async attachReviewSummaries(products: ReturnType<typeof mapCatalogProduct>[]) {
    if (!products.length) return products;
    const productIds = products.map((product) => Number(product.id));
    const { data, error } = await this.clientFactory()
      .from("product_review_summaries")
      .select("product_id, review_count, average_rating")
      .in("product_id", productIds);
    if (error) throw new Error(`Could not load product ratings: ${error.message}`);
    const ratings = new Map(
      (data ?? []).flatMap((row) =>
        row.product_id === null
          ? []
          : [
              [
                row.product_id,
                {
                  average: Number(row.average_rating ?? 0),
                  count: Number(row.review_count ?? 0),
                },
              ] as const,
            ],
      ),
    );
    return products.map((product) => ({
      ...product,
      rating: ratings.get(Number(product.id)),
    }));
  }

  /** Whether the shop takes orders without stock. Unreadable means it does not. */
  private async madeToOrder() {
    const { data } = await this.clientFactory()
      .from("shop_settings")
      .select("made_to_order, make_days_min, make_days_max")
      .maybeSingle();
    return data?.made_to_order
      ? { minDays: data.make_days_min, maxDays: data.make_days_max }
      : undefined;
  }

  async featured() {
    const [{ data, error }, madeToOrder] = await Promise.all([
      this.clientFactory()
        .from("products")
        .select(catalogSelect)
        .eq("status", "active")
        .lte("published_at", "now")
        .order("published_at", { ascending: false }),
      this.madeToOrder(),
    ]);

    if (error)
      throw new Error(`Could not load the catalogue: ${error.message}`);
    return this.attachReviewSummaries(
      (data as CatalogProductRow[]).map((row) => mapCatalogProduct(row, madeToOrder)),
    );
  }

  /** Unreadable sales mean no ranking, never a broken page. */
  async salesRanks() {
    const { data } = await this.clientFactory().rpc("best_seller_ranks", undefined, { get: true });
    return new Map((data ?? []).map((row) => [String(row.product_id), row.rank] as const));
  }

  async bySlug(slug: string) {
    const [{ data, error }, madeToOrder] = await Promise.all([
      this.clientFactory()
        .from("products")
        .select(catalogSelect)
        .eq("status", "active")
        .lte("published_at", "now")
        .eq("slug", slug)
        .maybeSingle(),
      this.madeToOrder(),
    ]);

    if (error)
      throw new Error(`Could not load product ${slug}: ${error.message}`);
    if (!data) return null;
    const [product] = await this.attachReviewSummaries([
      mapCatalogProduct(data as CatalogProductRow, madeToOrder),
    ]);
    return product;
  }
}
