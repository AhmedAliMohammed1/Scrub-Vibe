import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BundleCard } from "@/features/commercial/bundle-card";
import { demoProducts } from "@/features/catalog/demo-catalog";
import type { Product, ProductColour } from "@/features/catalog/types";

const addToCart = vi.hoisted(() => vi.fn());
vi.mock("@/components/store/cart-provider", () => ({
  useShop: () => ({ addToCart }),
}));

beforeEach(() => addToCart.mockClear());
afterEach(cleanup);

const base = demoProducts[0];
// Every listed size exists; only the ones in `inStock` can be bought.
const colour = (
  code: string,
  en: string,
  ar: string,
  inStock: string[],
  sizes = ["S", "M", "L"],
): ProductColour => ({
  id: code,
  code,
  swatch: "#171717",
  name: { en, ar },
  sizes: inStock,
  variants: Object.fromEntries(
    inStock.map((size) => [size, `${code}-${size}`]),
  ),
  allVariants: Object.fromEntries(
    sizes.map((size) => [size, `${code}-${size}`]),
  ),
  stockBySize: Object.fromEntries(
    sizes.map((size) => [size, inStock.includes(size) ? 3 : 0]),
  ),
  inStock: inStock.length > 0,
});

const product = (id: string, en: string, colors: ProductColour[]): Product => ({
  ...base,
  id,
  slug: `piece-${id}`,
  title: { en, ar: `${en} عربي` },
  colors,
  sizes: ["S", "M", "L"],
  inStock: colors.some((item) => item.inStock),
  images: [],
});

// Black S is sold out, so the old button would have added Black M instead.
const scrubs = product("1", "Test scrubs", [
  colour("black", "Black", "أسود", ["M", "L"]),
  colour("blue", "Blue", "أزرق", ["S"]),
  colour("olive", "Olive", "زيتي", []),
]);
const coat = product("2", "Test coat", [
  colour("white", "White", "أبيض", ["S", "M"]),
]);

const bundle = (products: Product[]) => ({
  id: 1,
  slug: "test-set",
  title: { en: "Test set", ar: "طقم تجريبي" },
  description: { en: "Made-up set", ar: "مجموعة تجريبية" },
  products,
});

const piece = (name: string) => within(screen.getByRole("group", { name }));
const radio = (group: string, name: string) =>
  piece(group).getByRole("radio", { name });
const addButton = () => screen.getByRole("button", { name: "Add set to bag" });

describe("bundle card choices", () => {
  it("chooses no colour or size for the shopper when there is more than one", () => {
    render(<BundleCard bundle={bundle([scrubs, coat])} locale="en" />);

    expect(
      piece("Test scrubs").queryByRole("radio", { checked: true }),
    ).toBeNull();
    // A single colour needs no choice, but its size still does.
    expect(radio("Test coat", "White")).toBeChecked();
    expect(radio("Test coat", "S")).not.toBeChecked();
    expect(addButton()).toBeDisabled();
    fireEvent.click(addButton());
    expect(addToCart).not.toHaveBeenCalled();
  });

  it("adds exactly the chosen colour and size of every piece", () => {
    render(<BundleCard bundle={bundle([scrubs, coat])} locale="en" />);

    fireEvent.click(radio("Test scrubs", "Black"));
    fireEvent.click(radio("Test scrubs", "L"));
    expect(addButton()).toBeDisabled();
    expect(screen.getByText(/\(1 left\)/)).toBeInTheDocument();
    fireEvent.click(radio("Test coat", "M"));
    fireEvent.click(addButton());

    expect(addToCart.mock.calls).toEqual([
      [scrubs, { colourCode: "black", size: "L" }],
      [coat, { colourCode: "white", size: "M" }],
    ]);
  });

  it("does not let a sold-out colour or size be chosen", () => {
    render(<BundleCard bundle={bundle([scrubs, coat])} locale="en" />);

    expect(radio("Test scrubs", "Olive (Out of stock)")).toBeDisabled();
    fireEvent.click(radio("Test scrubs", "Black"));
    expect(radio("Test scrubs", "S (Out of stock)")).toBeDisabled();
    fireEvent.click(radio("Test scrubs", "S (Out of stock)"));
    fireEvent.click(radio("Test coat", "S"));
    expect(addButton()).toBeDisabled();
  });

  it("clears the size, not swaps it, when the new colour does not have it", () => {
    render(<BundleCard bundle={bundle([scrubs, coat])} locale="en" />);
    fireEvent.click(radio("Test coat", "S"));
    fireEvent.click(radio("Test scrubs", "Black"));
    fireEvent.click(radio("Test scrubs", "M"));
    expect(addButton()).toBeEnabled();

    fireEvent.click(radio("Test scrubs", "Blue"));
    expect(piece("Test scrubs").getByText("Choose a size")).toBeInTheDocument();
    expect(addButton()).toBeDisabled();
  });

  it("asks for each copy separately when a set holds two of one piece", () => {
    render(<BundleCard bundle={bundle([coat, coat])} locale="en" />);
    const [first, second] = screen.getAllByRole("group", { name: "Test coat" });

    fireEvent.click(within(first).getByRole("radio", { name: "S" }));
    fireEvent.click(within(second).getByRole("radio", { name: "M" }));
    fireEvent.click(addButton());

    expect(addToCart.mock.calls.map(([, choice]) => choice.size)).toEqual([
      "S",
      "M",
    ]);
  });

  it("cannot add a set with a sold-out piece", () => {
    const gone = product("3", "Gone coat", [
      colour("white", "White", "أبيض", []),
    ]);
    render(<BundleCard bundle={bundle([scrubs, gone])} locale="en" />);

    expect(
      screen.getByRole("button", { name: "Set unavailable" }),
    ).toBeDisabled();
    expect(piece("Gone coat").getByText("Out of stock")).toBeInTheDocument();
  });

  it("asks in Arabic and adds the same choices", () => {
    render(<BundleCard bundle={bundle([scrubs, coat])} locale="ar" />);
    const button = screen.getByRole("button", { name: "أضف المجموعة" });

    expect(button).toBeDisabled();
    fireEvent.click(radio("Test scrubs عربي", "أزرق"));
    fireEvent.click(radio("Test scrubs عربي", "S"));
    fireEvent.click(radio("Test coat عربي", "S"));
    fireEvent.click(button);

    expect(addToCart.mock.calls).toEqual([
      [scrubs, { colourCode: "blue", size: "S" }],
      [coat, { colourCode: "white", size: "S" }],
    ]);
  });
});
