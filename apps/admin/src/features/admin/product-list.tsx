import Image from "next/image";
import { Package, TriangleAlert } from "lucide-react";
import { ProductTableActions } from "@/features/admin/product-table-actions";
import { setProductDepositAction } from "@/features/admin/actions";
import { StockEditor, type StockCell } from "@/features/admin/stock-editor";
import { formatMoney } from "@/lib/money";
import type { Locale } from "@/lib/i18n";

export type AdminProduct = {
  id: number;
  slug: string;
  status: "draft" | "active" | "scheduled" | "archived";
  gender: string | null;
  base_price_minor: number;
  cod_deposit_minor: number;
  compare_at_price_minor: number | null;
  updated_at: string;
  product_translations: { locale: string; title: string }[];
  product_images: { storage_path: string; alt_en: string; position: number }[];
  product_variants: {
    id: number;
    sku: string;
    is_active: boolean;
    inventory: {
      on_hand: number;
      reserved: number;
      low_stock_threshold: number;
    } | null;
    product_variant_values?: {
      product_option_values: {
        label_en: string;
        label_ar: string;
        position: number;
        product_options: { code: string } | null;
      } | null;
    }[];
  }[];
};

export const productSelect = `
  id,
  slug,
  status,
  gender,
  base_price_minor,
  cod_deposit_minor,
  compare_at_price_minor,
  updated_at,
  product_translations(locale, title),
  product_images(storage_path, alt_en, position),
  product_variants(
    id,
    sku,
    is_active,
    inventory(on_hand, reserved, low_stock_threshold),
    product_variant_values(product_option_values(label_en, label_ar, position, product_options(code)))
  )
`;

/** Colour and size of each variant, in the order the shop shows them. */
/** Sizes that can be bought. Removed colours and sizes stay in the database, switched off. */
function onSale(product: AdminProduct) {
  return product.product_variants.filter((variant) => variant.is_active);
}

function stockCells(product: AdminProduct, locale: Locale): StockCell[] {
  return onSale(product)
    .map((variant) => {
      const values = (variant.product_variant_values ?? []).map((item) => item.product_option_values);
      const colour = values.find((value) => value?.product_options?.code === "color");
      const size = values.find((value) => value?.product_options?.code === "size");
      const sleeve = values.find((value) => value?.product_options?.code === "sleeve");
      const label = (value: typeof colour) => (locale === "ar" ? value?.label_ar : value?.label_en);
      return {
        order: (colour?.position ?? 0) * 100_000 + (sleeve?.position ?? 0) * 1000 + (size?.position ?? 0),
        cell: {
          variantId: variant.id,
          // Each sleeve length has its own shelf, so it gets its own row.
          colour: [label(colour), label(sleeve)].filter(Boolean).join(" · "),
          size: (locale === "ar" ? size?.label_ar : size?.label_en) ?? variant.sku,
          onHand: variant.inventory?.on_hand ?? 0,
          reserved: variant.inventory?.reserved ?? 0,
        },
      };
    })
    .sort((a, b) => a.order - b.order)
    .map((item) => item.cell);
}
export function ProductRow({
  product,
  locale,
  madeToOrder,
}: {
  product: AdminProduct;
  locale: Locale;
  /** An empty shelf is normal when pieces are made to order. */
  madeToOrder?: boolean;
}) {
  const ar = locale === "ar";
  const title =
    product.product_translations.find((item) => item.locale === locale)
      ?.title ??
    product.product_translations.find((item) => item.locale === "en")?.title ??
    product.slug;
  const image = product.product_images.toSorted(
    (a, b) => a.position - b.position,
  )[0];
  const stock = onSale(product).reduce(
    (sum, variant) =>
      sum +
      Math.max(
        0,
        (variant.inventory?.on_hand ?? 0) - (variant.inventory?.reserved ?? 0),
      ),
    0,
  );
  const low = madeToOrder || product.status === "archived" ? [] : onSale(product).filter((variant) => {
    const inventory = variant.inventory;
    return (
      inventory &&
      inventory.on_hand - inventory.reserved <= inventory.low_stock_threshold
    );
  });

  return (
    <tr className="align-top max-md:grid max-md:grid-cols-2 max-md:gap-3 max-md:p-4">
      <td className="px-4 py-4 max-md:col-span-2 max-md:p-0">
        <div className="flex gap-3 md:min-w-[230px]">
          <div className="relative size-16 shrink-0 overflow-hidden rounded-xs bg-neutral-100">
            {image ? (
              <Image src={image.storage_path} alt={image.alt_en} fill sizes="64px" className="object-cover" />
            ) : (
              <Package className="absolute inset-0 m-auto text-neutral-300" />
            )}
          </div>
          <div>
            <strong className="block max-w-[260px] text-base">{title}</strong>
            <span className="mt-1 block">
              <StatusBadge status={product.status} locale={locale} />
            </span>
          </div>
        </div>
      </td>
      <td className="px-4 py-4 max-md:p-0">
        <strong className="text-base whitespace-nowrap">{formatMoney(product.base_price_minor, locale)}</strong>
        {!product.cod_deposit_minor && (
          <span className="mt-1 block text-xs font-bold text-amber-700">
            {ar ? "بدون مقدم دفع" : "No deposit set"}
          </span>
        )}
      </td>
      <td className="px-4 py-4 max-md:p-0">
        <strong className="text-base">{stock}</strong> <span className="text-sm text-neutral-500">{ar ? "بالمخزن" : "in stock"}</span>
        {low.length > 0 && (
          <span className="mt-1 flex items-center gap-1 text-xs font-bold text-amber-800">
            <TriangleAlert size={12} aria-hidden="true" />
            {ar ? `${low.length} مقاس قارب على النفاد` : `${low.length} sizes running out`}
          </span>
        )}
      </td>
      <td className="px-4 py-4 max-md:col-span-2 max-md:p-0">
        <ProductTableActions
          productId={product.id}
          slug={product.slug}
          title={title}
          status={product.status}
          locale={locale}
        >
          <section className="grid gap-2">
            <h3 className="text-sm font-bold">{ar ? "المخزون" : "Stock"}</h3>
            <StockEditor cells={stockCells(product, locale)} locale={locale} />
          </section>
          <form action={setProductDepositAction} className="flex items-end gap-2 border-t border-black/10 pt-3">
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="productId" value={product.id} />
            <label className="grid gap-1 text-sm font-bold">
              {ar ? "مقدم الدفع عند الاستلام (ج.م)" : "Cash on delivery deposit (EGP)"}
              <input
                name="deposit"
                type="number"
                min="0.01"
                max={product.base_price_minor / 100}
                step="0.01"
                required
                defaultValue={product.cod_deposit_minor / 100 || ""}
                className="h-11 w-32 border border-black/15 px-2 text-base"
              />
            </label>
            <button className="h-11 rounded-full bg-[#073b36] px-4 text-sm font-bold text-white">{ar ? "حفظ" : "Save"}</button>
          </form>
        </ProductTableActions>
      </td>
    </tr>
  );
}

function StatusBadge({ status, locale }: { status: AdminProduct["status"]; locale: Locale }) {
  const styles = {
    active: "bg-emerald-100 text-emerald-800",
    draft: "bg-neutral-100 text-neutral-700",
    scheduled: "bg-blue-100 text-blue-800",
    archived: "bg-stone-200 text-stone-600",
  };
  const statusNames = {
    active: ["In the shop", "في المتجر"],
    draft: ["Hidden", "مخفي"],
    scheduled: ["Scheduled", "مجدول"],
    archived: ["Archived", "مؤرشف"],
  };
  return (
    <span
      className={`inline-block rounded-full px-2.5 py-1 text-xs font-bold ${styles[status]}`}
    >
      {statusNames[status][locale === "ar" ? 1 : 0]}
    </span>
  );
}

export function catalogueMetrics(products: AdminProduct[]) {
  let retailValue = 0;
  let lowStockVariants = 0;
  for (const product of products) {
    for (const variant of onSale(product)) {
      const inventory = variant.inventory;
      if (!inventory) continue;
      const available = Math.max(0, inventory.on_hand - inventory.reserved);
      retailValue += available * product.base_price_minor;
      if (product.status !== "archived" && available <= inventory.low_stock_threshold) lowStockVariants += 1;
    }
  }
  return {
    active: products.filter((product) => product.status === "active").length,
    drafts: products.filter((product) => product.status === "draft").length,
    lowStockVariants,
    retailValue,
  };
}

export function MiniMetric({
  label,
  value,
  tone,
}: {
  label: string;
  value: number | string;
  tone?: "green" | "amber";
}) {
  return (
    <article
      className={`border p-4 ${tone === "amber" ? "border-amber-300 bg-amber-50" : tone === "green" ? "border-emerald-200 bg-emerald-50" : "border-black/10 bg-white"}`}
    >
      <p className="text-xs font-bold text-neutral-500">
        {label}
      </p>
      <strong className="mt-2 block font-serif text-2xl font-normal">
        {typeof value === "number" ? value.toLocaleString() : value}
      </strong>
    </article>
  );
}
