import "server-only";
import { requireRoles } from "@/server/auth/roles";
import type { Json } from "@/types/database";
import type { Lookups, ProductPreset, StockOption } from "./types";
import type { Locale } from "@/lib/i18n";

/** The money book is for admins only; the database functions check this again. */
export const requireMoneyAccess = () => requireRoles(["admin", "super_admin"]);

export function unwrap<Value>({ data, error }: { data: Json | null; error: { message: string } | null }): Value {
  if (error || data === null) throw new Error("The accounts could not be loaded.");
  return data as unknown as Value;
}

export async function loadLookups() {
  const { supabase } = await requireMoneyAccess();
  const [result, { data: shop }] = await Promise.all([
    supabase.rpc("money_lookups"),
    supabase.from("shop_settings").select("made_to_order").maybeSingle(),
  ]);
  const lookups = { ...unwrap<Lookups>(result), madeToOrder: shop?.made_to_order ?? false };
  return { supabase, lookups };
}

/** Every colour and size that can be sold outside the website, with how many are free. */
export async function loadStockOptions(supabase: Awaited<ReturnType<typeof requireMoneyAccess>>["supabase"]) {
  return unwrap<StockOption[]>(await supabase.rpc("money_stock_options"));
}

/** Active products, used to name the ones with no cost yet. */
export async function loadProductPresets(
  supabase: Awaited<ReturnType<typeof requireMoneyAccess>>["supabase"],
  locale: Locale,
): Promise<ProductPreset[]> {
  const { data } = await supabase
    .from("products")
    .select("id, base_price_minor, product_translations(locale, title), product_costs(cost_minor)")
    .eq("status", "active")
    .order("id");
  return ((data ?? []) as unknown as {
    id: number;
    base_price_minor: number;
    product_translations: { locale: string; title: string }[];
    product_costs: { cost_minor: number } | null;
  }[]).map((product) => ({
    id: product.id,
    title:
      product.product_translations.find((item) => item.locale === locale)?.title ??
      product.product_translations[0]?.title ??
      `#${product.id}`,
    priceMinor: product.base_price_minor,
    costMinor: product.product_costs?.cost_minor ?? null,
  }));
}
