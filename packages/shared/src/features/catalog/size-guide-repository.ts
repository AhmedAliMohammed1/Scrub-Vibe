import { createPublicClient } from "@/lib/supabase/public";
import { hasSupabaseEnvironment } from "@/lib/supabase/config";
import type { Audience, ProductSizeChart, SizeChartRow } from "./size-guide-types";
import { DEFAULT_SIZE_CHARTS, mapRowToSizeChartEntry } from "./size-guide";

const fallback = (): ProductSizeChart => ({ ...DEFAULT_SIZE_CHARTS, product: null });

/** The general women's and men's charts, plus the product's own when it has one. */
export async function getSizeChartForProduct(productId?: number | null): Promise<ProductSizeChart> {
  try {
    if (!hasSupabaseEnvironment()) return fallback();
    const supabase = createPublicClient();
    const query = supabase.from("size_chart_entries").select("*");
    const { data, error } = await (productId && productId > 0
      ? query.or(`product_id.is.null,product_id.eq.${Math.trunc(productId)}`)
      : query.is("product_id", null)
    ).order("sort_order", { ascending: true });
    if (error || !data) return fallback();

    // Rows without a chest measurement predate the garment chart.
    const entries = (data as unknown as SizeChartRow[])
      .map(mapRowToSizeChartEntry)
      .filter((entry) => entry.chestCm !== null);
    const general = (audience: Audience) => {
      const rows = entries.filter((entry) => entry.productId === null && entry.category === audience);
      return rows.length ? rows : DEFAULT_SIZE_CHARTS[audience];
    };
    const own = entries.filter((entry) => entry.productId !== null);
    return { women: general("women"), men: general("men"), product: own.length ? own : null };
  } catch (error) {
    console.warn("[size-guide] Failed to fetch size chart from database, using defaults:", error);
    return fallback();
  }
}
