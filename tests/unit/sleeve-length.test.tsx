import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useEffect } from "react";
import { AddProduct } from "@/components/store/add-product";
import { ShopProvider, useShop } from "@/components/store/cart-provider";
import { ProductCard } from "@/components/store/product-card";
import { BundleCard } from "@/features/commercial/bundle-card";
import { mapSyncCartLine } from "@/features/cart/repository";
import { saveFit } from "@/features/catalog/fit-profile";
import { mapCatalogProduct, type CatalogProductRow } from "@/features/catalog/map-supabase-product";
import { defaultSleeve, sleeveName, variantRows, withSleeve } from "@/features/catalog/sleeves";
import { SleeveOptionField } from "../../apps/admin/src/features/admin/sleeve-option-field";
import { updateProductAction } from "../../apps/admin/src/features/admin/actions";

const rpc = vi.hoisted(() => vi.fn(async () => ({ data: true, error: null })));

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/features/cart/actions", () => ({
  clearCartAction: vi.fn(),
  removeCartItemAction: vi.fn(),
  syncCartAndWishlistAction: vi.fn(),
  toggleWishlistItemAction: vi.fn(),
  updateCartItemQuantityAction: vi.fn(),
}));
vi.mock("@/lib/supabase/config", () => ({ hasSupabaseEnvironment: () => false }));
vi.mock("@/server/auth/roles", () => ({ requireRoles: vi.fn(async () => ({ supabase: { rpc }, userId: "staff" })) }));
vi.mock("@/lib/revalidate-storefront", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }));

// Navy in S and M. Each size is a separate piece per sleeve length.
const SIZES = [
  { id: 11, code: "s", label: "S" },
  { id: 12, code: "m", label: "M" },
];
const LENGTHS = { short: { id: 21, first: 100 }, long: { id: 22, first: 200 } } as const;

function row(lengths: ("short" | "long")[]): CatalogProductRow {
  const value = (id: number, code: string, en: string, ar: string, position: number) => ({
    id, code, label_en: en, label_ar: ar, position, swatch_hex: code === "navy" ? "#172c52" : null,
  });
  const variants = (lengths.length ? lengths : [undefined]).flatMap((length) =>
    SIZES.map((size, index) => ({
      id: (length ? LENGTHS[length].first : 300) + index,
      is_active: true,
      inventory: { on_hand: length === "long" ? 0 : 5, reserved: 0, low_stock_threshold: 1 },
      product_variant_values: [1, size.id, ...(length ? [LENGTHS[length].id] : [])].map((id) => ({ option_value_id: id })),
    })),
  );
  return {
    id: 7,
    slug: "set",
    gender: "women",
    base_price_minor: 50000,
    compare_at_price_minor: null,
    cod_deposit_minor: 10000,
    product_translations: [
      { locale: "en", title: "Scrub set", description: "" },
      { locale: "ar", title: "طقم سكراب", description: "" },
    ],
    product_images: [],
    product_options: [
      { code: "color", position: 10, product_option_values: [value(1, "navy", "Navy", "كحلي", 10)] },
      { code: "size", position: 20, product_option_values: SIZES.map((size, i) => value(size.id, size.code, size.label, size.label, i)) },
      ...(lengths.length
        ? [{
            code: "sleeve",
            position: 30,
            product_option_values: [
              value(22, "long", "Full sleeve", "كم كامل", 2),
              value(21, "short", "Half sleeve", "نص كم", 1),
            ],
          }]
        : []),
    ],
    product_variants: variants,
  };
}

const both = mapCatalogProduct(row(["short", "long"]), { minDays: 3, maxDays: 5 });
const longOnly = mapCatalogProduct(row(["long"]), { minDays: 3, maxDays: 5 });
const none = mapCatalogProduct(row([]), { minDays: 3, maxDays: 5 });

let shop: ReturnType<typeof useShop>;
function Peek() {
  const value = useShop();
  useEffect(() => {
    shop = value;
  });
  return null;
}
const inShop = (node: React.ReactNode) =>
  render(
    <ShopProvider>
      <Peek />
      {node}
    </ShopProvider>,
  );
const bag = () => shop.cartItems.map((line) => [line.variantId, line.sleeve, line.size]);
const addButton = () => screen.getAllByRole("button", { name: /Add to shopping bag|Added to your bag/ })[0];

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  saveFit({ preference: "regular" });
  window.history.replaceState(null, "", "/en/products/set");
  rpc.mockClear();
});
afterEach(cleanup);

describe("sleeve length in the catalogue", () => {
  it("offers half then full, each with its own pieces and stock", () => {
    expect(both.sleeves).toEqual(["short", "long"]);
    expect(both.colors[0].bySleeve?.short?.variants).toEqual({ S: "100", M: "101" });
    expect(both.colors[0].bySleeve?.long?.variants).toEqual({ S: "200", M: "201" });
    expect(both.colors[0].variants).toEqual({ S: "100", M: "101" });
    expect(withSleeve(both, "long").colors[0].variants).toEqual({ S: "200", M: "201" });
    expect(withSleeve(both, "long").colors[0].stockBySize).toEqual({ S: 0, M: 0 });
    expect(both.sizes).toEqual(["S", "M"]);
    expect(defaultSleeve(both)).toBe("short");
  });

  it("handles one length and no choice at all", () => {
    expect(longOnly.sleeves).toEqual(["long"]);
    expect(longOnly.colors[0].variants).toEqual({ S: "200", M: "201" });
    expect(none.sleeves).toBeUndefined();
    expect(none.colors[0].variants).toEqual({ S: "300", M: "301" });
    expect(withSleeve(none, "long")).toBe(none);
  });

  it("names the lengths and lists every piece", () => {
    expect(sleeveName("short", "ar")).toBe("نص كم");
    expect(sleeveName("long", "ar")).toBe("كم كامل");
    expect(sleeveName("long", "en")).toBe("Full sleeve");
    expect(sleeveName(null, "en")).toBeUndefined();
    expect(variantRows(both).map((item) => `${item.sleeve}-${item.size}-${item.variantId}`)).toEqual([
      "short-S-100", "short-M-101", "long-S-200", "long-M-201",
    ]);
    expect(variantRows(none).map((item) => item.variantId)).toEqual(["300", "301"]);
  });

  it("keeps the length on a bag loaded from the account", () => {
    const line = mapSyncCartLine({ product_id: 7, variant_id: 200, colour_code: "navy", size: "S", sleeve: "long" });
    expect(line).toMatchObject({ sleeve: "long", key: "7:navy:S:long" });
    expect(mapSyncCartLine({ product_id: 7, variant_id: 300, colour_code: "navy", size: "S", sleeve: null }).key).toBe("7:navy:S");
  });
});

describe("product page", () => {
  it("starts on half sleeve and adds the length the shopper picks", () => {
    inShop(<AddProduct product={both} locale="en" />);
    expect(screen.getByRole("radio", { name: /Half sleeve/ })).toBeChecked();
    fireEvent.click(addButton());
    fireEvent.click(screen.getByRole("radio", { name: /Full sleeve/ }));
    expect(window.location.search).toContain("sleeve=long");
    fireEvent.click(addButton());
    expect(bag()).toEqual([["100", "short", "S"], ["200", "long", "S"]]);
    expect(new Set(shop.cartItems.map((line) => line.key)).size).toBe(2);
  });

  it("keeps a size that follows measurements out of the link when the length changes", () => {
    saveFit({ preference: "regular", weightKg: 60 });
    inShop(<AddProduct product={both} locale="en" />);
    fireEvent.click(screen.getByRole("radio", { name: /Full sleeve/ }));
    expect(window.location.search).toContain("sleeve=long");
    expect(window.location.search).not.toContain("size=");
  });

  it("opens on the length in the link", () => {
    inShop(<AddProduct product={both} locale="en" initialSleeve="long" initialSize="M" />);
    expect(screen.getByRole("radio", { name: /Full sleeve/ })).toBeChecked();
    fireEvent.click(addButton());
    expect(bag()).toEqual([["201", "long", "M"]]);
  });

  it("speaks Arabic, and shows a single length without asking", () => {
    inShop(<AddProduct product={longOnly} locale="ar" />);
    const group = screen.getByRole("group", { name: /طول الكم/ });
    expect(within(group).getAllByRole("radio")).toHaveLength(1);
    expect(within(group).getByRole("radio", { name: /كم كامل/ })).toBeChecked();
  });

  it("asks nothing when the product has no sleeve choice", () => {
    inShop(<AddProduct product={none} locale="en" />);
    expect(screen.queryByRole("group", { name: /Sleeve length/ })).toBeNull();
    fireEvent.click(addButton());
    expect(bag()).toEqual([["300", undefined, "S"]]);
  });
});

describe("quick add and sets", () => {
  it("shows the length next to the sizes before adding from a card", () => {
    inShop(<ProductCard product={both} locale="en" />);
    fireEvent.click(screen.getByRole("button", { name: "Quick add" }));
    expect(bag()).toEqual([]);
    fireEvent.click(screen.getByRole("radio", { name: /Full sleeve/ }));
    fireEvent.click(screen.getByRole("button", { name: "M" }));
    expect(bag()).toEqual([["201", "long", "M"]]);
  });

  it("will not sell a set until the length is chosen", () => {
    inShop(
      <BundleCard
        locale="en"
        bundle={{ id: 1, slug: "set", title: { en: "Set", ar: "طقم" }, description: { en: "", ar: "" }, products: [both] }}
      />,
    );
    const add = screen.getByRole("button", { name: "Add set to bag" });
    // Only one colour, so colour is settled; the sizes wait for the length.
    expect(screen.queryByRole("radio", { name: "S" })).toBeNull();
    expect(add).toBeDisabled();
    fireEvent.click(screen.getByRole("radio", { name: /Full sleeve/ }));
    fireEvent.click(screen.getByRole("radio", { name: "M" }));
    fireEvent.click(add);
    expect(bag()).toEqual([["201", "long", "M"]]);
  });
});

describe("admin", () => {
  it("offers both lengths by default and remembers a saved product's answer", () => {
    const { unmount } = render(<SleeveOptionField locale="ar" />);
    expect(screen.getAllByRole("radio")).toHaveLength(4);
    expect(screen.getByRole("radio", { name: /نص كم وكم كامل/ })).toBeChecked();
    unmount();
    render(<SleeveOptionField locale="en" defaultValue="long" existing />);
    expect(screen.getByRole("radio", { name: /Full sleeve only/ })).toBeChecked();
    fireEvent.click(screen.getByRole("radio", { name: /Not needed/ }));
    expect(screen.getByText(/Press save to apply/)).toBeInTheDocument();
  });

  it.each([
    ["both", ["short", "long"]],
    ["short", ["short"]],
    ["long", ["long"]],
    ["none", []],
    [undefined, undefined],
  ])("saves the answer %s", async (choice, lengths) => {
    const form = new FormData();
    const fields: Record<string, string> = {
      productId: "7", locale: "en", slug: "set", titleEn: "Scrub set", titleAr: "طقم سكراب",
      descriptionEn: "", descriptionAr: "", categoryId: "1", gender: "women", status: "active",
      price: "500", compareAt: "", cost: "", codDeposit: "100", material: "", fit: "",
      colours: JSON.stringify([{ code: "navy", en: "Navy", ar: "كحلي", hex: "#172c52" }]),
      sizes: "S, M",
      ...(choice && { sleeves: choice }),
    };
    for (const [key, value] of Object.entries(fields)) form.set(key, value);
    const result = await updateProductAction({ status: "idle" }, form);
    expect(result.status).toBe("success");
    const call = rpc.mock.calls.find((item) => (item as unknown[])[0] === "admin_update_product") as unknown as [string, { p_sleeves?: string[] }];
    expect(call[1].p_sleeves).toEqual(lengths);
  });
});
