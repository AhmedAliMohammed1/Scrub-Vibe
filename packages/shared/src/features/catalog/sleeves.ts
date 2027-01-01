import type { Locale } from "../../lib/i18n";
import type { Product } from "./types";

/** Half sleeve or full sleeve. */
export type Sleeve = "short" | "long";

const NAMES: Record<Sleeve, Record<Locale, string>> = {
  short: { ar: "نص كم", en: "Half sleeve" },
  long: { ar: "كم كامل", en: "Full sleeve" },
};

export function isSleeve(value: unknown): value is Sleeve {
  return value === "short" || value === "long";
}

/** The words for a length, or nothing when the piece has no sleeve choice. */
export function sleeveName(sleeve: unknown, locale: Locale): string | undefined {
  return isSleeve(sleeve) ? NAMES[sleeve][locale] : undefined;
}

/** The length shown first: half sleeve, unless only full sleeve can be ordered. */
export function defaultSleeve(product: Product): Sleeve | undefined {
  return (
    product.sleeves?.find((sleeve) => product.colors.some((colour) => colour.bySleeve?.[sleeve]?.inStock)) ??
    product.sleeves?.[0]
  );
}

/**
 * The product as sold in one sleeve length: every colour carries that length's
 * sizes, variants and stock. A product with no sleeve choice comes back as it is.
 */
export function withSleeve(product: Product, sleeve?: string): Product {
  if (!product.sleeves?.length) return product;
  const length = product.sleeves.find((item) => item === sleeve) ?? defaultSleeve(product)!;
  return {
    ...product,
    colors: product.colors.map((colour) => ({ ...colour, ...colour.bySleeve?.[length] })),
  };
}

/** Every piece a product can be ordered as: colour, sleeve length and size. */
export function variantRows(product: Product) {
  return product.colors.flatMap((colour) => {
    const lengths: { sleeve?: Sleeve; stock: Pick<typeof colour, "sizes" | "allVariants" | "stockBySize"> }[] = product.sleeves?.length
      ? product.sleeves.map((sleeve) => ({ sleeve, stock: colour.bySleeve?.[sleeve] ?? colour }))
      : [{ stock: colour }];
    return lengths.flatMap(({ sleeve, stock }) =>
      Object.entries(stock.allVariants).map(([size, variantId]) => ({
        colour,
        sleeve,
        size,
        variantId,
        quantity: stock.stockBySize[size] ?? 0,
        orderable: stock.sizes.includes(size),
      })),
    );
  });
}
