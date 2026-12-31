import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ProductCard } from "@/components/store/product-card";
import { demoProducts } from "@/features/catalog/demo-catalog";
import type { Product, ProductColour } from "@/features/catalog/types";

const addToCart = vi.hoisted(() => vi.fn());
vi.mock("@/components/store/cart-provider", () => ({
  useShop: () => ({ wishlist: [], toggleWishlist: vi.fn(), addToCart }),
}));

beforeEach(() => addToCart.mockClear());
afterEach(cleanup);

const base = demoProducts[0];
const colour = (
  code: string,
  en: string,
  ar: string,
  inStock: boolean,
): ProductColour => ({
  ...base.colors[0],
  id: code,
  code,
  name: { en, ar },
  inStock,
});
const product: Product = {
  ...base,
  colors: [
    colour("black", "Black", "أسود", true),
    colour("blue", "Blue", "أزرق", true),
    colour("olive", "Olive", "زيتي", false),
  ],
  images: [
    {
      ...base.image,
      alt: { en: "Black set", ar: "طقم أسود" },
      colourCode: "black",
      position: 0,
    },
    {
      ...base.image,
      alt: { en: "Blue set", ar: "طقم أزرق" },
      colourCode: "blue",
      position: 1,
    },
  ],
};

describe("product card colour selection", () => {
  it.each([
    ["en", "Blue"],
    ["ar", "أزرق"],
  ] as const)(
    "previews and carries the selected colour into every product link in %s",
    (locale, label) => {
      const { container } = render(
        <ProductCard product={product} locale={locale} />,
      );
      fireEvent.click(screen.getByRole("button", { name: label }));

      expect(screen.getByRole("button", { name: label })).toHaveAttribute(
        "aria-pressed",
        "true",
      );
      expect(screen.getAllByRole("button", { pressed: true })).toHaveLength(1);
      expect(container.querySelector("img")).toHaveAttribute(
        "alt",
        locale === "en" ? "Blue set" : "طقم أزرق",
      );
      for (const link of container.querySelectorAll("a")) {
        const url = new URL(link.getAttribute("href")!, "https://example.com");
        expect(url.pathname).toBe(`/${locale}/products/${product.slug}`);
        expect(url.searchParams.get("colour")).toBe("blue");
      }
    },
  );

  it("asks for a size, then adds the first available colour or the chosen one", () => {
    render(<ProductCard product={product} locale="en" />);
    const size = base.colors[0].sizes[1];
    fireEvent.click(screen.getByRole("button", { name: "Quick add" }));
    expect(addToCart).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: size }));
    // Keyboard users land back on the button that opened the picker.
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Added to bag" }));
    expect(addToCart).toHaveBeenLastCalledWith(product, {
      colourCode: "black",
      size,
    });

    fireEvent.click(screen.getByRole("button", { name: "Blue" }));
    fireEvent.click(screen.getByRole("button", { name: "Added to bag" }));
    fireEvent.click(screen.getByRole("button", { name: size }));
    expect(addToCart).toHaveBeenLastCalledWith(product, {
      colourCode: "blue",
      size,
    });
  });

  it("never quick adds a different colour when the chosen one is sold out", () => {
    render(<ProductCard product={product} locale="en" />);
    fireEvent.click(
      screen.getByRole("button", { name: "Olive (Out of stock)" }),
    );
    expect(screen.getByRole("button", { name: "Quick add" })).toBeDisabled();
  });
});
