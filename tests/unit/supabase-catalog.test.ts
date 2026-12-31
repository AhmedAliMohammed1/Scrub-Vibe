import { describe, expect, it } from "vitest";
import {
  mapCatalogProduct,
  type CatalogProductRow,
} from "@/features/catalog/map-supabase-product";

const row: CatalogProductRow = {
  id: 42,
  slug: "female-design-2-scrub-set",
  gender: "women",
  base_price_minor: 85000,
  cod_deposit_minor: 10000,
  compare_at_price_minor: 100000,
  product_translations: [
    {
      locale: "en",
      title: "Women's Design 2 Scrub Set",
      description: "Made for long shifts.",
    },
    {
      locale: "ar",
      title: "طقم سكراب حريمي تصميم ٢",
      description: "مصمم للشيفتات الطويلة.",
    },
  ],
  product_images: [
    {
      id: 1,
      storage_path: "/images/scrub-vibe/female-design-2.webp",
      alt_en: "Women's Design 2 Scrub Set",
      alt_ar: "طقم سكراب حريمي تصميم ٢",
      position: 10,
      colour_code: null,
    },
  ],
  product_options: [
    {
      code: "color",
      position: 10,
      product_option_values: [
        {
          id: 1,
          code: "bone",
          label_en: "Bone",
          label_ar: "عاجي",
          position: 10,
          swatch_hex: "#ede5d5",
        },
        {
          id: 5,
          code: "navy",
          label_en: "Navy",
          label_ar: "كحلي",
          position: 20,
          swatch_hex: "#172c52",
        },
      ],
    },
    {
      code: "size",
      position: 20,
      product_option_values: [
        {
          id: 3,
          code: "m",
          label_en: "M",
          label_ar: "M",
          position: 30,
          swatch_hex: null,
        },
        {
          id: 2,
          code: "s",
          label_en: "S",
          label_ar: "S",
          position: 20,
          swatch_hex: null,
        },
        {
          id: 4,
          code: "l",
          label_en: "L",
          label_ar: "L",
          position: 40,
          swatch_hex: null,
        },
      ],
    },
  ],
  product_variants: [
    {
      id: 10,
      is_active: true,
      inventory: { on_hand: 9, reserved: 0, low_stock_threshold: 3 },
      product_variant_values: [{ option_value_id: 1 }, { option_value_id: 2 }],
    },
    {
      id: 11,
      is_active: true,
      inventory: { on_hand: 9, reserved: 0, low_stock_threshold: 3 },
      product_variant_values: [{ option_value_id: 1 }, { option_value_id: 3 }],
    },
    {
      id: 13,
      is_active: true,
      inventory: { on_hand: 4, reserved: 0, low_stock_threshold: 3 },
      product_variant_values: [{ option_value_id: 5 }, { option_value_id: 3 }],
    },
    {
      id: 12,
      is_active: false,
      inventory: { on_hand: 9, reserved: 0, low_stock_threshold: 3 },
      product_variant_values: [{ option_value_id: 1 }, { option_value_id: 4 }],
    },
  ],
};

describe("Supabase catalogue mapping", () => {
  it("keeps the audience and adds the managed category as a collection", () => {
    const product = mapCatalogProduct({
      ...row,
      categories: {
        slug: "lab-coats",
        category_translations: [
          { locale: "en", name: "Lab coats" },
          { locale: "ar", name: "بالطو طبي" },
        ],
      },
    });
    expect(product.category).toBe("women");
    expect(product.collection).toEqual({
      slug: "lab-coats",
      name: { en: "Lab coats", ar: "بالطو طبي" },
    });
  });

  it("maps normalized localized rows to the storefront product", () => {
    expect(mapCatalogProduct(row)).toEqual({
      id: "42",
      slug: "female-design-2-scrub-set",
      title: {
        en: "Women's Design 2 Scrub Set",
        ar: "طقم سكراب حريمي تصميم ٢",
      },
      description: {
        en: "Made for long shifts.",
        ar: "مصمم للشيفتات الطويلة.",
      },
      category: "women",
      price: 85000,
      codDeposit: 10000,
      availabilityPending: false,
      compareAt: 100000,
      color: "#ede5d5",
      colorCode: "bone",
      colorName: { en: "Bone", ar: "عاجي" },
      colors: [
        {
          id: "1",
          code: "bone",
          swatch: "#ede5d5",
          name: { en: "Bone", ar: "عاجي" },
          sizes: ["S", "M"],
          variants: { S: "10", M: "11" },
          allVariants: { S: "10", M: "11" },
          stockBySize: { S: 9, M: 9, L: 0 },
          inStock: true,
        },
        {
          id: "5",
          code: "navy",
          swatch: "#172c52",
          name: { en: "Navy", ar: "كحلي" },
          sizes: ["M"],
          variants: { M: "13" },
          allVariants: { M: "13" },
          stockBySize: { S: 0, M: 4, L: 0 },
          inStock: true,
        },
      ],
      sizes: ["S", "M"],
      inStock: true,
      badge: "sale",
      art: "clay",
      image: {
        src: "/images/scrub-vibe/female-design-2.webp",
        alt: {
          en: "Women's Design 2 Scrub Set",
          ar: "طقم سكراب حريمي تصميم ٢",
        },
      },
      images: [
        {
          id: 1,
          src: "/images/scrub-vibe/female-design-2.webp",
          alt: {
            en: "Women's Design 2 Scrub Set",
            ar: "طقم سكراب حريمي تصميم ٢",
          },
          colourCode: null,
          position: 10,
        },
      ],
    });
  });

  it("lets every size on sale be ordered when pieces are made to order", () => {
    const empty = {
      ...row,
      product_variants: row.product_variants.map((variant) => ({
        ...variant,
        inventory: { on_hand: 0, reserved: 0, low_stock_threshold: 3 },
      })),
    };
    expect(mapCatalogProduct(empty).inStock).toBe(false);

    const product = mapCatalogProduct(empty, { minDays: 3, maxDays: 5 });
    expect(product.inStock).toBe(true);
    expect(product.madeToOrder).toEqual({ minDays: 3, maxDays: 5 });
    expect(product.colors.map((colour) => colour.sizes)).toEqual([["S", "M"], ["M"]]);
    // The inactive size stays unsellable, and nothing is reported as running low.
    expect(product.colors[0].variants).toEqual({ S: "10", M: "11" });
    expect(product.colors[0].stockBySize).toEqual({ S: 0, M: 0, L: 0 });
    expect(product.badge).toBe("sale");
  });

  it("falls back safely when an Arabic translation or options are absent", () => {
    expect(
      mapCatalogProduct({
        ...row,
        compare_at_price_minor: null,
        product_translations: [row.product_translations[0]],
        product_images: [],
        product_options: [],
        product_variants: [],
      }),
    ).toMatchObject({
      title: {
        en: "Women's Design 2 Scrub Set",
        ar: "Women's Design 2 Scrub Set",
      },
      description: { en: "Made for long shifts.", ar: "Made for long shifts." },
      color: "#c8b298",
      colorCode: "natural",
      colorName: { en: "Natural", ar: "طبيعي" },
      colors: [
        {
          id: "natural",
          code: "natural",
          swatch: "#c8b298",
          name: { en: "Natural", ar: "طبيعي" },
          sizes: [],
          variants: {},
          inStock: false,
        },
      ],
      sizes: [],
      inStock: false,
      badge: "new",
      art: "sand",
      image: {
        src: "/images/scrub-vibe/female-collection.webp",
        alt: {
          en: "Women's Design 2 Scrub Set",
          ar: "Women's Design 2 Scrub Set",
        },
      },
    });
  });
});
