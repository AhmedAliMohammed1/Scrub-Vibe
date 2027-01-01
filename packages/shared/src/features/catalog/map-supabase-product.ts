import type { Locale } from "../../lib/i18n";
import type { Database } from "@/types/database";
import type { ColourStock, Product, ProductColour } from "./types";
import { defaultSleeve, isSleeve, withSleeve, type Sleeve } from "./sleeves";

type ProductTranslation = Pick<
  Database["public"]["Tables"]["product_translations"]["Row"],
  "locale" | "title" | "description"
>;

type ProductImage = Pick<
  Database["public"]["Tables"]["product_images"]["Row"],
  "id" | "storage_path" | "alt_en" | "alt_ar" | "position" | "colour_code"
>;

type OptionValue = Pick<
  Database["public"]["Tables"]["product_option_values"]["Row"],
  "id" | "code" | "label_en" | "label_ar" | "position" | "swatch_hex"
>;

type ProductOption = Pick<
  Database["public"]["Tables"]["product_options"]["Row"],
  "code" | "position"
> & { product_option_values: OptionValue[] };

type VariantValue = Pick<
  Database["public"]["Tables"]["product_variant_values"]["Row"],
  "option_value_id"
>;

type Inventory = Pick<
  Database["public"]["Tables"]["inventory"]["Row"],
  "low_stock_threshold" | "on_hand" | "reserved"
>;

type ProductVariant = Pick<
  Database["public"]["Tables"]["product_variants"]["Row"],
  "id" | "is_active"
> & {
  inventory: Inventory | null;
  product_variant_values: VariantValue[];
};

export type CatalogProductRow = Pick<
  Database["public"]["Tables"]["products"]["Row"],
  "id" | "slug" | "gender" | "base_price_minor" | "compare_at_price_minor" | "cod_deposit_minor"
> & {
  product_translations: ProductTranslation[];
  product_images: ProductImage[];
  product_options: ProductOption[];
  product_variants: ProductVariant[];
  categories?: {
    slug: string;
    category_translations: { locale: string; name: string }[];
  } | null;
};

function titleFor(translations: ProductTranslation[], locale: "en" | "ar") {
  return translations.find((translation) => translation.locale === locale)
    ?.title;
}

function descriptionFor(
  translations: ProductTranslation[],
  locale: "en" | "ar",
) {
  return (
    translations.find((translation) => translation.locale === locale)
      ?.description ?? ""
  );
}

function artFor(swatch: string | null | undefined): Product["art"] {
  const normalized = swatch?.toLowerCase();
  if (normalized === "#ede5d5") return "clay";
  if (normalized === "#3e4532") return "olive";
  if (normalized === "#282725") return "ink";
  return "sand";
}

function mapCollection(category: NonNullable<CatalogProductRow["categories"]>) {
  const nameFor = (locale: Locale) =>
    category.category_translations.find((item) => item.locale === locale)?.name;
  const en = nameFor("en") ?? category.slug;
  return { slug: category.slug, name: { en, ar: nameFor("ar") ?? en } };
}

export function mapCatalogProduct(
  row: CatalogProductRow,
  madeToOrder?: Product["madeToOrder"],
): Product {
  const colorOption = row.product_options.find(
    (option) => option.code === "color",
  );
  const sizeOption = row.product_options.find(
    (option) => option.code === "size",
  );
  const activeVariants = row.product_variants.filter(
    (variant) => variant.is_active,
  );
  const inStockVariants = activeVariants.filter((variant) => {
    const inventory = variant.inventory;
    return inventory !== null && inventory.on_hand - inventory.reserved > 0;
  });
  // Made to order, every size on sale can be bought; the stock only says what is ready.
  const orderableVariants = madeToOrder ? activeVariants : inStockVariants;
  const sizeValues = (sizeOption?.product_option_values ?? []).toSorted(
    (a, b) => a.position - b.position,
  );
  const variantHasValues = (variant: ProductVariant, ...valueIds: number[]) => {
    const variantValueIds = new Set(
      variant.product_variant_values.map((value) => value.option_value_id),
    );
    return valueIds.every((id) => variantValueIds.has(id));
  };
  // The sleeve lengths on sale, half sleeve first.
  const sleeveValues = (row.product_options.find((option) => option.code === "sleeve")?.product_option_values ?? [])
    .filter((value) => isSleeve(value.code) && activeVariants.some((variant) => variantHasValues(variant, value.id)))
    .toSorted((a, b) => a.position - b.position);
  const stockFor = (colourId: number, sleeveId?: number): ColourStock => {
    const ids = sleeveId === undefined ? [colourId] : [colourId, sleeveId];
    const find = (list: ProductVariant[], sizeId: number) =>
      list.find((variant) => variantHasValues(variant, sizeId, ...ids));
    const byId = (list: ProductVariant[]) =>
      Object.fromEntries(
        sizeValues.flatMap((size) => {
          const variant = find(list, size.id);
          return variant ? [[size.label_en, String(variant.id)]] : [];
        }),
      );
    const availableSizes = sizeValues
      .filter((size) => find(orderableVariants, size.id))
      .map((size) => size.label_en);
    return {
      sizes: availableSizes,
      variants: byId(orderableVariants),
      allVariants: byId(activeVariants),
      stockBySize: Object.fromEntries(
        sizeValues.map((size) => {
          const inventory = find(activeVariants, size.id)?.inventory;
          return [size.label_en, Math.max(0, (inventory?.on_hand ?? 0) - (inventory?.reserved ?? 0))];
        }),
      ),
      inStock: availableSizes.length > 0,
    };
  };
  const colors: ProductColour[] = (colorOption?.product_option_values ?? [])
    .toSorted((a, b) => a.position - b.position)
    .map((color) => {
      const bySleeve = sleeveValues.length
        ? (Object.fromEntries(
            sleeveValues.map((sleeve) => [sleeve.code, stockFor(color.id, sleeve.id)]),
          ) as Partial<Record<Sleeve, ColourStock>>)
        : undefined;
      return {
        id: String(color.id),
        code: color.code,
        swatch: color.swatch_hex ?? "#c8b298",
        name: { en: color.label_en, ar: color.label_ar },
        ...(bySleeve ? bySleeve[sleeveValues[0].code as Sleeve]! : stockFor(color.id)),
        bySleeve,
      };
    });
  const fallbackColour: ProductColour = {
    id: "natural",
    code: "natural",
    swatch: "#c8b298",
    name: { en: "Natural", ar: "طبيعي" },
    sizes: [],
    variants: {},
    allVariants: {},
    stockBySize: {},
    inStock: false,
  };
  const primaryColour =
    colors.find((colour) => colour.inStock) ?? colors[0] ?? fallbackColour;
  const sizes = [...new Set(colors.flatMap((colour) =>
    colour.bySleeve ? Object.values(colour.bySleeve).flatMap((stock) => stock.sizes) : colour.sizes,
  ))].toSorted(
    (a, b) =>
      sizeValues.findIndex((value) => value.label_en === a) -
      sizeValues.findIndex((value) => value.label_en === b),
  );
  const hasLowStockVariant = activeVariants.some((variant) => {
    const inventory = variant.inventory;
    return (
      inventory !== null &&
      inventory.on_hand - inventory.reserved <= inventory.low_stock_threshold
    );
  });
  const mappedImages = (row.product_images ?? [])
    .toSorted((a, b) => a.position - b.position)
    .map((img) => ({
      id: img.id,
      src: img.storage_path,
      alt: {
        en: img.alt_en || titleFor(row.product_translations, "en") || row.slug,
        ar:
          img.alt_ar ||
          titleFor(row.product_translations, "ar") ||
          img.alt_en ||
          titleFor(row.product_translations, "en") ||
          row.slug,
      },
      colourCode: img.colour_code,
      position: img.position,
    }));
  const primaryImage = mappedImages[0];

  const product: Product = {
    id: String(row.id),
    slug: row.slug,
    title: {
      en: titleFor(row.product_translations, "en") ?? row.slug,
      ar:
        titleFor(row.product_translations, "ar") ??
        titleFor(row.product_translations, "en") ??
        row.slug,
    },
    description: {
      en: descriptionFor(row.product_translations, "en"),
      ar:
        descriptionFor(row.product_translations, "ar") ||
        descriptionFor(row.product_translations, "en"),
    },
    category: row.gender ?? "unisex",
    collection: row.categories ? mapCollection(row.categories) : undefined,
    price: row.base_price_minor,
    codDeposit: row.cod_deposit_minor,
    compareAt: row.compare_at_price_minor ?? undefined,
    color: primaryColour.swatch,
    colorCode: primaryColour.code,
    colorName: primaryColour.name,
    colors: colors.length ? colors : [fallbackColour],
    sizes,
    sleeves: sleeveValues.length ? sleeveValues.map((value) => value.code as Sleeve) : undefined,
    inStock: orderableVariants.length > 0,
    madeToOrder,
    availabilityPending: row.product_variants.length === 0,
    badge: row.compare_at_price_minor
      ? "sale"
      : !madeToOrder && hasLowStockVariant
        ? "low"
        : "new",
    art: artFor(primaryColour.swatch),
    images: mappedImages,
    image: {
      src: primaryImage?.src ?? "/images/scrub-vibe/no-photo.webp",
      alt: {
        en:
          primaryImage?.alt.en ??
          titleFor(row.product_translations, "en") ??
          row.slug,
        ar:
          primaryImage?.alt.ar ??
          titleFor(row.product_translations, "ar") ??
          primaryImage?.alt.en ??
          titleFor(row.product_translations, "en") ??
          row.slug,
      },
    },
  };
  // Colours start on the length the shopper sees first.
  return withSleeve(product, defaultSleeve(product));
}
