import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AddProduct } from "@/components/store/add-product";
import { ShopProvider } from "@/components/store/cart-provider";
import { saveFit } from "@/features/catalog/fit-profile";
import { DEFAULT_SIZE_CHARTS, recommendSize } from "@/features/catalog/size-guide";
import type { Product } from "@/features/catalog/types";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/features/cart/actions", () => ({
  clearCartAction: vi.fn(),
  removeCartItemAction: vi.fn(),
  syncCartAndWishlistAction: vi.fn(),
  toggleWishlistItemAction: vi.fn(),
  updateCartItemQuantityAction: vi.fn(),
}));

const sizes = ["XS", "S", "M", "L", "XL"];
const variants = Object.fromEntries(sizes.map((size) => [size, `v-${size}`]));
const product: Product = {
  id: "1",
  slug: "set",
  title: { en: "Set", ar: "طقم" },
  description: { en: "Set", ar: "طقم" },
  category: "women",
  price: 50000,
  codDeposit: 10000,
  color: "#073b36",
  colorCode: "teal",
  colorName: { en: "Teal", ar: "تيل" },
  sizes,
  inStock: true,
  art: "ink",
  image: { src: "/a.jpg", alt: { en: "a", ar: "a" } },
  colors: [{
    id: "c-1",
    code: "teal",
    name: { en: "Teal", ar: "تيل" },
    swatch: "#073b36",
    inStock: true,
    sizes,
    variants,
    allVariants: variants,
    stockBySize: Object.fromEntries(sizes.map((size) => [size, 5])),
  }],
};

const suggested = (weightKg: number) =>
  recommendSize(DEFAULT_SIZE_CHARTS.women, { preference: "regular", weightKg }, "women")!.size;

const show = (props: { initialSize?: string } = {}) =>
  render(
    <ShopProvider>
      <AddProduct product={product} locale="en" {...props} />
    </ShopProvider>,
  );

const pressed = () =>
  screen.getAllByRole("button", { pressed: true }).map((button) => button.getAttribute("aria-label")).filter((label) => sizes.includes(label ?? ""));

async function openGuide() {
  fireEvent.click(screen.getByRole("button", { name: /your size|not sure of your size/i }));
  return within(await screen.findByRole("dialog"));
}

beforeEach(() => {
  window.localStorage.clear();
  saveFit({ preference: "regular" });
  window.history.replaceState(null, "", "/en/products/set");
});
afterEach(cleanup);

describe("the size on the product page", () => {
  it("moves to the suggested size as soon as measurements are typed", async () => {
    show();
    expect(pressed()).toEqual(["XS"]);

    const guide = await openGuide();
    fireEvent.change(guide.getByLabelText("Weight"), { target: { value: "66" } });

    expect(pressed()).toEqual([suggested(66)]);
    expect(guide.getByText(/^Selected ·/)).toBeInTheDocument();
    fireEvent.click(guide.getByRole("button", { name: "Done" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(pressed()).toEqual([suggested(66)]);
    expect(new URL(window.location.href).searchParams.get("size")).toBe(suggested(66));
  });

  it("replaces an earlier tap with new measurements, and lets a later tap win", async () => {
    show();
    fireEvent.click(screen.getByRole("button", { name: "XL" }));

    const guide = await openGuide();
    fireEvent.change(guide.getByLabelText("Weight"), { target: { value: "61" } });
    expect(pressed()).toEqual([suggested(61)]);
    fireEvent.click(guide.getByRole("button", { name: "Close" }));

    fireEvent.click(screen.getByRole("button", { name: "S" }));
    expect(pressed()).toEqual(["S"]);
    await openGuide();
    expect(pressed()).toEqual(["S"]);
  });

  it("starts on the size saved measurements point to", () => {
    saveFit({ preference: "regular", weightKg: 66 });
    show();
    expect(pressed()).toEqual([suggested(66)]);
    expect(screen.getByText("· from your measurements")).toBeInTheDocument();
  });

  it("keeps the size a link asks for", () => {
    saveFit({ preference: "regular", weightKg: 66 });
    show({ initialSize: "XL" });
    expect(pressed()).toEqual(["XL"]);
  });
});
