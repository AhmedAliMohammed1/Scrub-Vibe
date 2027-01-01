import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AddProduct } from "@/components/store/add-product";
import { ShopProvider } from "@/components/store/cart-provider";
import { StockNotifyForm } from "@/features/commercial/stock-notify-form";
import { mapSyncCartLine, mergeCartLines, syncCartAndWishlistWithSupabase } from "@/features/cart/repository";
import { withSleeve } from "@/features/catalog/sleeves";
import type { ColourStock, Product } from "@/features/catalog/types";
import { productSchema, updateProductSchema } from "../../apps/admin/src/features/admin/schemas";
import {
  renderOrderPlaced, renderPaymentApproved, renderOrderProcessing,
  renderOrderShipped, renderOrderOutForDelivery, renderOrderDelivered,
  renderOrderCancelled, renderOrderStatusNote, renderStaffNewOrder,
  type OrderEmailData,
} from "@/features/notifications/email";
import { renderFirstReminder, renderSecondReminder, renderDiscountOffer } from "@/features/cart-recovery/emails";
import type { RecoveryEmailData } from "@/features/cart-recovery/types";
import { GET as merchantFeed } from "../../apps/storefront/src/app/api/google/merchant-feed/route";

const mocks = vi.hoisted(() => ({ featured: vi.fn() }));
vi.mock("@/lib/catalog", () => ({ catalog: { featured: mocks.featured } }));
vi.mock("@/features/auth/site-url", () => ({ getSiteOrigin: () => "https://shop.example.test" }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/features/cart/actions", () => ({
  clearCartAction: vi.fn(), removeCartItemAction: vi.fn(),
  syncCartAndWishlistAction: vi.fn(), toggleWishlistItemAction: vi.fn(),
  updateCartItemQuantityAction: vi.fn(),
}));
vi.mock("@/lib/supabase/config", () => ({ hasSupabaseEnvironment: () => false }));

// One colour/size, two real variant IDs, with deliberately different stock.
function product(): Product {
  const short: ColourStock = { sizes: ["M"], variants: { M: "101" }, allVariants: { M: "101" }, stockBySize: { M: 4 }, inStock: true };
  const long: ColourStock = { sizes: [], variants: {}, allVariants: { M: "201" }, stockBySize: { M: 0 }, inStock: false };
  return {
    id: "7", slug: "sleeve-set", title: { en: "Scrub set", ar: "طقم سكراب" },
    description: { en: "A scrub set", ar: "طقم طبي" }, category: "women",
    price: 50000, codDeposit: 10000, color: "#172c52", colorCode: "navy",
    colorName: { en: "Navy", ar: "كحلي" }, sizes: ["M"], sleeves: ["short", "long"],
    colors: [{ id: "navy", code: "navy", swatch: "#172c52", name: { en: "Navy", ar: "كحلي" }, ...short, bySleeve: { short, long } }],
    inStock: true, art: "ink", image: { src: "/test.png", alt: { en: "Set", ar: "طقم" } },
  };
}

const line = (sleeve: "short" | "long", quantity = 1) => mapSyncCartLine({
  product_id: 7, variant_id: sleeve === "short" ? 101 : 201,
  colour_code: "navy", size: "M", sleeve, quantity, price_minor: 50000,
});

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  window.history.replaceState(null, "", "/en/products/sleeve-set");
  vi.clearAllMocks();
});
afterEach(cleanup);

describe("sleeves during account bag reconciliation", () => {
  it("keeps opposite sleeves separate and replaces only the matching server quantity", () => {
    const local = [line("short", 2), line("long", 3)];
    const incoming = [line("long", 4)];
    const merged = mergeCartLines(local, incoming);
    expect(merged.map(({ sleeve, quantity }) => [sleeve, quantity])).toEqual([["short", 2], ["long", 4]]);
    expect(mergeCartLines(merged, incoming)).toEqual(merged);
    expect(local[1].quantity).toBe(3);
    expect(incoming[0].quantity).toBe(4);
  });

  it("sends both variant IDs to account sync and restores both sleeve keys", async () => {
    const rpc = vi.fn().mockResolvedValue({ error: null, data: {
      cart: [
        { product_id: 7, variant_id: 101, colour_code: "navy", size: "M", sleeve: "short", quantity: 2 },
        { product_id: 7, variant_id: 201, colour_code: "navy", size: "M", sleeve: "long", quantity: 1 },
      ], wishlist: [],
    } });
    const result = await syncCartAndWishlistWithSupabase(
      { rpc } as unknown as Parameters<typeof syncCartAndWishlistWithSupabase>[0],
      [{ variantId: "101", quantity: 2 }, { variantId: "201", quantity: 1 }], [],
    );
    expect(rpc).toHaveBeenCalledWith("sync_customer_cart_and_wishlist", {
      p_cart: [{ variant_id: 101, quantity: 2 }, { variant_id: 201, quantity: 1 }], p_wishlist: [],
    });
    expect(result?.cart.map(({ key, sleeve }) => [key, sleeve])).toEqual([
      ["7:navy:M:short", "short"], ["7:navy:M:long", "long"],
    ]);
  });

  it.each([null, "unknown", "LONG", "both", "", 42])("does not invent a sleeve for invalid account data %s", (sleeve) => {
    expect(mapSyncCartLine({ product_id: 7, colour_code: "navy", size: "M", sleeve })).toMatchObject({ key: "7:navy:M", sleeve: undefined });
  });
});

describe("invalid product links and independent availability", () => {
  it("falls back from an unknown URL sleeve to half sleeve", () => {
    window.history.replaceState(null, "", "/en/products/sleeve-set?sleeve=unknown");
    render(<ShopProvider><AddProduct product={product()} locale="en" initialSleeve="unknown" /></ShopProvider>);
    expect(screen.getByRole("radio", { name: /Half sleeve/ })).toBeChecked();
    expect(screen.getByRole("radio", { name: /Full sleeve/ })).not.toBeChecked();
    fireEvent.click(screen.getByRole("radio", { name: /Full sleeve/ }));
    expect(new URLSearchParams(window.location.search).get("sleeve")).toBe("long");
  });

  it("falls back to the offered sleeve when a link requests a removed length", () => {
    const item = product();
    item.sleeves = ["short"];
    render(<ShopProvider><AddProduct product={item} locale="en" initialSleeve="long" /></ShopProvider>);
    expect(screen.getByRole("radio", { name: /Half sleeve/ })).toBeChecked();
    expect(screen.queryByRole("radio", { name: /Full sleeve/ })).toBeNull();
  });

  it("switches stock without changing the product price or mutating the original", () => {
    const item = product();
    const original = JSON.stringify(item);
    const long = withSleeve(item, "long");
    expect(long.price).toBe(item.price);
    expect(long.colors[0].stockBySize.M).toBe(0);
    expect(long.colors[0].allVariants.M).toBe("201");
    expect(withSleeve(item, "short").colors[0].stockBySize.M).toBe(4);
    expect(JSON.stringify(item)).toBe(original);
  });

  it.each(["en", "ar"] as const)("stock alerts identify the out-of-stock sleeve in %s", (locale) => {
    render(<StockNotifyForm product={product()} locale={locale} />);
    const select = screen.getByRole("combobox");
    const label = locale === "en" ? "Navy · M · Full sleeve" : "كحلي · M · كم كامل";
    expect(within(select).getByRole("option", { name: label })).toHaveValue("201");
    expect(within(select).getAllByRole("option")).toHaveLength(2); // placeholder + long
    expect(within(select).queryByRole("option", { name: /Half sleeve|نص كم/ })).toBeNull();
  });
});

describe("admin sleeve validation", () => {
  const valid = {
    productId: "7", locale: "en", slug: "sleeve-set", titleEn: "Scrub set", titleAr: "طقم سكراب",
    descriptionEn: "", descriptionAr: "", categoryId: "1", gender: "women", status: "active",
    price: "500", codDeposit: "100", compareAt: "", cost: "", material: "", fit: "",
    colours: JSON.stringify([{ code: "navy", en: "Navy", ar: "كحلي", hex: "#172c52" }]),
    sizes: "M", stock: "4", lowStockThreshold: "1",
  };
  for (const [name, schema] of [["create", productSchema], ["update", updateProductSchema]] as const) {
    it.each(["both", "short", "long", "none", undefined])(`${name} accepts supported sleeve value %s`, (sleeves) => {
      expect(schema.safeParse({ ...valid, sleeves }).success).toBe(true);
    });
    it.each(["invalid", "SHORT", "", null, ["short", "long"], 1])(`${name} rejects invalid sleeve value %s`, (sleeves) => {
      const parsed = schema.safeParse({ ...valid, sleeves });
      expect(parsed.success).toBe(false);
      if (!parsed.success) expect(parsed.error.issues.some((issue) => issue.path[0] === "sleeves")).toBe(true);
    });
  }
});

const order: OrderEmailData = {
  order_number: "SV-SLEEVE", customer_name: "Sleeve QA", email: "qa@example.test",
  total_minor: 100000, subtotal_minor: 100000, shipping_minor: 0, payment_method: "vodafone_cash",
  items: ["short", "long"].map((sleeve) => ({
    title_en: "Scrub set", title_ar: "طقم سكراب", colour_en: "Navy", colour_ar: "كحلي",
    size: "M", sleeve, quantity: 1, line_total_minor: 50000,
  })),
};
const recovery: RecoveryEmailData = {
  customerName: "Sleeve QA", email: "qa@example.test", cartValueMinor: 100000,
  restoreCartUrl: "https://shop.example.test/en/cart", unsubscribeUrl: "https://shop.example.test/unsubscribe",
  items: order.items.map((item, index) => ({
    variantId: String(101 + index * 100), productId: "7", slug: "sleeve-set", titleEn: item.title_en,
    titleAr: item.title_ar, colourEn: item.colour_en, colourAr: item.colour_ar, size: item.size,
    sleeve: item.sleeve, imageUrl: null, quantity: 1, priceMinor: 50000, lineTotalMinor: 50000,
  })),
};

describe("sleeve names in email bodies (no mail sent)", () => {
  const orderTemplates = {
    placed: renderOrderPlaced, paid: renderPaymentApproved, processing: renderOrderProcessing,
    shipped: renderOrderShipped, outForDelivery: renderOrderOutForDelivery,
    delivered: renderOrderDelivered, cancelled: renderOrderCancelled,
    statusNote: (data: OrderEmailData, locale: "en" | "ar") => renderOrderStatusNote(data, locale, "Update", "processing"),
  };
  for (const [name, template] of Object.entries(orderTemplates)) {
    it.each(["en", "ar"] as const)(`${name} identifies both lengths in %s`, (locale) => {
      const { html } = template(order, locale);
      expect(html).toContain(locale === "en" ? "Half sleeve" : "نص كم");
      expect(html).toContain(locale === "en" ? "Full sleeve" : "كم كامل");
    });
  }
  it("staff new-order email identifies both lengths", () => {
    expect(renderStaffNewOrder(order).html).toContain("Half sleeve");
    expect(renderStaffNewOrder(order).html).toContain("Full sleeve");
  });
  for (const [name, template] of Object.entries({ first: renderFirstReminder, second: renderSecondReminder, discount: renderDiscountOffer })) {
    it.each(["en", "ar"] as const)(`${name} recovery reminder identifies both lengths in %s`, (locale) => {
      const { html } = template(recovery, locale);
      expect(html).toContain(locale === "en" ? "Half sleeve" : "نص كم");
      expect(html).toContain(locale === "en" ? "Full sleeve" : "كم كامل");
    });
  }
  it("does not add a sleeve to a lab-coat email item", () => {
    const { html } = renderOrderPlaced({ ...order, items: [{ ...order.items[0], sleeve: null }] }, "en");
    expect(html).not.toMatch(/Half sleeve|Full sleeve|undefined/);
  });
});

describe("merchant feed sleeve variants", () => {
  it("emits unique IDs, sleeve-specific links, equal prices and independent stock", async () => {
    mocks.featured.mockResolvedValue([product()]);
    const response = await merchantFeed();
    const document = new DOMParser().parseFromString(await response.text(), "application/xml");
    const items = Array.from(document.querySelectorAll("item"));
    const field = (item: Element, name: string) => item.getElementsByTagName(name)[0]?.textContent;
    expect(items).toHaveLength(2);
    expect(items.map((item) => field(item, "g:id"))).toEqual(["101", "201"]);
    expect(items.map((item) => field(item, "g:item_group_id"))).toEqual(["7", "7"]);
    expect(items.map((item) => field(item, "g:price"))).toEqual(["500.00 EGP", "500.00 EGP"]);
    expect(items.map((item) => field(item, "g:availability"))).toEqual(["in_stock", "out_of_stock"]);
    for (const [index, sleeve] of ["short", "long"].entries()) {
      const url = new URL(field(items[index], "link")!);
      expect(url.searchParams.get("sleeve")).toBe(sleeve);
      expect(url.searchParams.get("colour")).toBe("navy");
      expect(url.searchParams.get("size")).toBe("M");
      expect(field(items[index], "title")).toContain(index ? "Full sleeve" : "Half sleeve");
    }
  });

  it("does not invent a sleeve link for products without the option", async () => {
    const item = product();
    delete item.sleeves;
    delete item.colors[0].bySleeve;
    mocks.featured.mockResolvedValue([item]);
    const document = new DOMParser().parseFromString(await (await merchantFeed()).text(), "application/xml");
    expect(document.querySelectorAll("item")).toHaveLength(1);
    expect(new URL(document.querySelector("item link")!.textContent!).searchParams.has("sleeve")).toBe(false);
  });
});
