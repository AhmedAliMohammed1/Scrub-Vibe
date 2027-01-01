import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ProductCard } from "@/components/store/product-card";
import { orderByBestSellers } from "@/features/catalog/best-sellers";
import { demoProducts } from "@/features/catalog/demo-catalog";
import type { Product } from "@/features/catalog/types";
import { publicFetchOptions } from "@/lib/supabase/public-fetch";
import { SupabaseCatalog } from "@/server/catalog/supabase-catalog";

vi.mock("@/components/store/cart-provider", () => ({
  useShop: () => ({ wishlist: [], toggleWishlist: vi.fn(), addToCart: vi.fn() }),
}));
afterEach(cleanup);

const products: Product[] = ["newest", "newer", "older", "oldest"].map((id) => ({
  ...demoProducts[0],
  id,
}));
const ids = (list: Product[]) => list.map((product) => product.id);

describe("best sellers first", () => {
  it("leads with what sells and keeps the rest in the order it arrived", () => {
    const ranks = new Map([["older", 1], ["oldest", 2]]);
    expect(ids(orderByBestSellers(products, ranks))).toEqual(["older", "oldest", "newest", "newer"]);
  });

  it("keeps the newer product first when two sell the same", () => {
    const ranks = new Map([["oldest", 1], ["newer", 1]]);
    expect(ids(orderByBestSellers(products, ranks))).toEqual(["newer", "oldest", "newest", "older"]);
  });

  it("changes nothing before the first sale", () => {
    expect(ids(orderByBestSellers(products, new Map()))).toEqual(ids(products));
  });

  it.each([
    ["en", "Best seller"],
    ["ar", "الأكثر مبيعاً"],
  ] as const)("names a best seller in %s, in place of the New tag", (locale, label) => {
    const product: Product = { ...demoProducts[0], badge: "new" };
    const { rerender } = render(<ProductCard product={product} locale={locale} bestSeller />);
    expect(screen.getByText(label)).toBeTruthy();
    expect(screen.queryByText(locale === "ar" ? "جديد" : "New")).toBeNull();
    rerender(<ProductCard product={product} locale={locale} />);
    expect(screen.queryByText(label)).toBeNull();
    expect(screen.getByText(locale === "ar" ? "جديد" : "New")).toBeTruthy();
  });

  it("keeps the discount beside the best seller tag", () => {
    const product: Product = { ...demoProducts[0], badge: "sale", price: 75000, compareAt: 100000 };
    render(<ProductCard product={product} locale="en" bestSeller />);
    expect(screen.getByText("Best seller")).toBeTruthy();
    expect(screen.getByText("-25%")).toBeTruthy();
  });

  it("is cached for a minute like the rest of the public catalogue", () => {
    const options = publicFetchOptions("https://example.supabase.co/rest/v1/rpc/best_seller_ranks");
    expect(options).toMatchObject({ cache: "force-cache", next: { revalidate: 60 } });
  });
});

describe("reading the sales ranking", () => {
  const ranksFrom = (result: unknown) =>
    new SupabaseCatalog(() => ({ rpc: async () => result }) as never).salesRanks();

  it("keys each rank by product id", async () => {
    const ranks = await ranksFrom({ data: [{ product_id: 6, rank: 1 }], error: null });
    expect([...ranks]).toEqual([["6", 1]]);
  });

  it("ranks nothing when sales cannot be read, so the page still loads", async () => {
    const ranks = await ranksFrom({ data: null, error: { message: "function does not exist" } });
    expect(ranks.size).toBe(0);
  });
});
