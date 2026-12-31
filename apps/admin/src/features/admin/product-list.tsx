import Image from "next/image";
import { Package, TriangleAlert } from "lucide-react";
import { ProductTableActions } from "@/features/admin/product-table-actions";
import { adjustInventoryAction, setProductDepositAction } from "@/features/admin/actions";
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
  cost_minor: number | null;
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
  cost_minor,
  updated_at,
  product_translations(locale, title),
  product_images(storage_path, alt_en, position),
  product_variants(
    id,
    sku,
    is_active,
    inventory(on_hand, reserved, low_stock_threshold)
  )
`;
export function ProductRow({
  product,
  locale,
}: {
  product: AdminProduct;
  locale: Locale;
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
  const stock = product.product_variants.reduce(
    (sum, variant) =>
      sum +
      Math.max(
        0,
        (variant.inventory?.on_hand ?? 0) - (variant.inventory?.reserved ?? 0),
      ),
    0,
  );
  const low = product.product_variants.filter((variant) => {
    const inventory = variant.inventory;
    return (
      inventory &&
      inventory.on_hand - inventory.reserved <= inventory.low_stock_threshold
    );
  });

  return (
    <tr className="align-top hover:bg-[#f7faf8] max-md:grid max-md:grid-cols-2 max-md:gap-3 max-md:p-4">
      <td className="px-4 py-4 max-md:col-span-2 max-md:p-0">
        <div className="flex gap-3 md:min-w-[230px]">
          <div className="relative size-16 shrink-0 overflow-hidden rounded-xs bg-neutral-100">
            {image ? (
              <Image
                src={image.storage_path}
                alt={image.alt_en}
                fill
                sizes="56px"
                className="object-cover"
              />
            ) : (
              <Package className="absolute inset-0 m-auto text-neutral-300" />
            )}
          </div>
          <div>
            <strong className="block max-w-[260px]">{title}</strong>
            <span className="mt-1 block text-xs text-neutral-500">
              {product.slug} · {product.product_variants.length} SKUs
            </span>
          </div>
        </div>
      </td>
      <td className="px-4 py-4 max-md:p-0">
        <StatusBadge status={product.status} />
      </td>
      <td className="px-4 py-4 whitespace-nowrap max-md:p-0">
        <strong>{formatMoney(product.base_price_minor, locale)}</strong>
        <span
          className={`mt-1 block text-xs ${product.cod_deposit_minor ? "text-[#0e7468]" : "font-bold text-amber-700"}`}
        >
          {product.cod_deposit_minor
            ? `${ar ? "مقدم COD" : "COD deposit"}: ${formatMoney(product.cod_deposit_minor, locale)}`
            : ar
              ? "مقدم COD غير محدد"
              : "COD deposit not configured"}
        </span>
        {product.cost_minor !== null && (
          <span className="mt-1 block text-xs text-neutral-500">
            {ar ? "التكلفة" : "Cost"}: {formatMoney(product.cost_minor, locale)}
          </span>
        )}
      </td>
      <td className="px-4 py-4 max-md:p-0">
        <strong>{stock}</strong> <span className="text-xs text-neutral-500 md:hidden">{ar ? "بالمخزن" : "in stock"}</span>
        <span className="mt-1 block text-xs text-neutral-500">
          {product.product_variants.length} {ar ? "متغير" : "variants"}
        </span>
      </td>
      <td className="px-4 py-4 max-md:p-0">
        {low.length ? (
          <span className="inline-flex items-center gap-1 bg-amber-100 px-2 py-1 text-xs font-bold text-amber-900">
            <TriangleAlert size={12} /> {low.length} {ar ? "منخفض" : "low"}
          </span>
        ) : (
          <span className="text-xs text-emerald-700">
            {ar ? "جيد" : "Healthy"}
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
        />
        <details className="mt-1">
          <summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold text-[#0e7468]">
            {ar ? "تعديل مقدم الدفع" : "Edit COD deposit"}
          </summary>
          <form
            action={setProductDepositAction}
            className="mt-1 flex items-end gap-2 border-s-2 border-[#0e7468]/20 ps-3"
          >
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="productId" value={product.id} />
            <label className="text-xs tracking-wider text-neutral-500">
              {ar ? "المبلغ (ج.م)" : "Amount (EGP)"}
              <input
                name="deposit"
                type="number"
                min="0.01"
                max={product.base_price_minor / 100}
                step="0.01"
                required
                defaultValue={product.cod_deposit_minor / 100 || ""}
                className="mt-1 h-11 w-28 border border-black/15 px-2 text-xs"
              />
            </label>
            <button className="h-11 bg-[#073b36] px-3 text-xs font-bold text-white">
              {ar ? "حفظ" : "Save"}
            </button>
          </form>
        </details>
        <details className="mt-1">
          <summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold text-[#0e7468]">
            {ar ? "تعديل المخزون" : "Adjust inventory"}
          </summary>
          <div className="mt-3 grid gap-2 border-s-2 border-[#0e7468]/20 ps-3">
            {product.product_variants.map((variant) => (
              <form
                key={variant.id}
                action={adjustInventoryAction}
                className="grid grid-cols-[1fr_70px_auto] items-end gap-2"
              >
                <input type="hidden" name="locale" value={locale} />
                <input type="hidden" name="variantId" value={variant.id} />
                <label className="text-xs tracking-wider text-neutral-500">
                  {variant.sku}
                  <input
                    name="reason"
                    required
                    minLength={3}
                    className="mt-1 h-11 w-full border border-black/15 px-2 text-xs"
                    placeholder={ar ? "سبب التعديل" : "Reason"}
                  />
                </label>
                <label className="text-xs tracking-wider text-neutral-500">
                  {ar ? "الكمية" : "Qty"}
                  <input
                    name="onHand"
                    type="number"
                    min="0"
                    required
                    defaultValue={variant.inventory?.on_hand ?? 0}
                    className="mt-1 h-11 w-full border border-black/15 px-2 text-xs"
                  />
                </label>
                <button className="h-11 bg-[#073b36] px-3 text-xs font-bold text-white">
                  {ar ? "حفظ" : "Save"}
                </button>
              </form>
            ))}
          </div>
        </details>
      </td>
    </tr>
  );
}

function StatusBadge({ status }: { status: AdminProduct["status"] }) {
  const styles = {
    active: "bg-emerald-100 text-emerald-800",
    draft: "bg-neutral-100 text-neutral-700",
    scheduled: "bg-blue-100 text-blue-800",
    archived: "bg-stone-200 text-stone-600",
  };
  return (
    <span
      className={`inline-block px-2 py-1 text-xs font-bold tracking-wide ${styles[status]}`}
    >
      {status}
    </span>
  );
}

export function catalogueMetrics(products: AdminProduct[]) {
  let retailValue = 0;
  let lowStockVariants = 0;
  for (const product of products) {
    for (const variant of product.product_variants) {
      const inventory = variant.inventory;
      if (!inventory) continue;
      const available = Math.max(0, inventory.on_hand - inventory.reserved);
      retailValue += available * product.base_price_minor;
      if (available <= inventory.low_stock_threshold) lowStockVariants += 1;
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
