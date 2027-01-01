import "@testing-library/jest-dom/vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AddProduct } from "@/components/store/add-product";
import type { Product } from "@/features/catalog/types";

vi.mock("@/components/store/cart-provider", () => ({
  useShop: () => ({ cart: 0, wishlist: [], addToCart: vi.fn(), toggleWishlist: vi.fn() }),
}));

const product: Product = {
  id: "1",
  slug: "scrub-top",
  title: { en: "Scrub top", ar: "بلوزة" },
  description: { en: "Top", ar: "بلوزة" },
  category: "women",
  price: 75000,
  codDeposit: 10000,
  color: "#073b36",
  colorCode: "teal",
  colorName: { en: "Teal", ar: "تيل" },
  sizes: ["S"],
  inStock: true,
  art: "ink",
  image: { src: "/a.jpg", alt: { en: "a", ar: "a" } },
  colors: [
    {
      id: "c1",
      code: "teal",
      name: { en: "Teal", ar: "تيل" },
      swatch: "#073b36",
      inStock: true,
      sizes: ["S"],
      variants: { S: "v1" },
      allVariants: { S: "v1" },
      stockBySize: { S: 5 },
    },
  ],
};

type Callback = (entries: { target: Element; isIntersecting: boolean }[]) => void;
const observers: { callback: Callback; targets: Element[] }[] = [];

class FakeObserver {
  record: { callback: Callback; targets: Element[] };
  constructor(callback: Callback) {
    this.record = { callback, targets: [] };
    observers.push(this.record);
  }
  observe(target: Element) {
    this.record.targets.push(target);
  }
  disconnect() {}
}

/** Reports whether the watched element is on screen. */
function scroll(match: (target: Element) => boolean, isIntersecting: boolean) {
  act(() => {
    for (const { callback, targets } of observers) {
      const entries = targets.filter(match).map((target) => ({ target, isIntersecting }));
      if (entries.length) callback(entries);
    }
  });
}

afterEach(() => {
  cleanup();
  observers.length = 0;
  vi.unstubAllGlobals();
});

describe("phone buy bar", () => {
  it("steps aside while the set below is on screen", () => {
    vi.stubGlobal("IntersectionObserver", FakeObserver);
    render(
      <>
        <AddProduct product={product} locale="en" />
        <section data-buy-set>Set</section>
      </>,
    );
    const isSet = (target: Element) => target.hasAttribute("data-buy-set");
    // The product's own button has scrolled away.
    scroll((target) => !isSet(target), false);
    expect(screen.getByRole("button", { name: "Add to bag" })).toBeInTheDocument();

    scroll(isSet, true);
    expect(screen.queryByRole("button", { name: "Add to bag" })).not.toBeInTheDocument();

    scroll(isSet, false);
    expect(screen.getByRole("button", { name: "Add to bag" })).toBeInTheDocument();
  });
});
