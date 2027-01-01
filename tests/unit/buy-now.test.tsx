import "@testing-library/jest-dom/vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useEffect } from "react";
import { AddProduct } from "@/components/store/add-product";
import { ShopProvider, useShop } from "@/components/store/cart-provider";
import { CheckoutForm } from "@/features/checkout/checkout-form";
import type { Product } from "@/features/catalog/types";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/features/cart/actions", () => ({
  clearCartAction: vi.fn(),
  removeCartItemAction: vi.fn(),
  syncCartAndWishlistAction: vi.fn(),
  toggleWishlistItemAction: vi.fn(),
  updateCartItemQuantityAction: vi.fn(),
}));
vi.mock("@/features/orders/claim-actions", () => ({
  checkEmailExistsAction: vi.fn(),
  claimOrderWithPasswordAction: vi.fn(),
  createAccountAndClaimOrderAction: vi.fn(),
}));
vi.mock("@/features/addresses/actions", () => ({ createCustomerAddressAction: vi.fn() }));
vi.mock("@/lib/supabase/config", () => ({ hasSupabaseEnvironment: () => false }));

function makeProduct(id: string, en: string, price: number): Product {
  return {
    id,
    slug: `p-${id}`,
    title: { en, ar: en },
    description: { en, ar: en },
    category: "women",
    price,
    codDeposit: 10000,
    color: "#073b36",
    colorCode: "teal",
    colorName: { en: "Teal", ar: "تيل" },
    sizes: ["S", "M"],
    inStock: true,
    art: "ink",
    image: { src: "/a.jpg", alt: { en: "a", ar: "a" } },
    colors: [
      {
        id: `c-${id}`,
        code: "teal",
        name: { en: "Teal", ar: "تيل" },
        swatch: "#073b36",
        inStock: true,
        sizes: ["S", "M"],
        variants: { S: `${id}-S`, M: `${id}-M` },
        allVariants: { S: `${id}-S`, M: `${id}-M` },
        stockBySize: { S: 5, M: 5 },
      },
    ],
  };
}
const inBag = makeProduct("1", "Bag top", 50000);
const picked = makeProduct("2", "Picked pants", 75000);

const zone = {
  id: 1,
  code: "cairo",
  nameEn: "Cairo",
  nameAr: "القاهرة",
  shippingFeeMinor: 5000,
  freeShippingThresholdMinor: null,
  codEnabled: true,
  codSurchargeMinor: 0,
  deliveryMinDays: 2,
  deliveryMaxDays: 3,
};

let shop: ReturnType<typeof useShop>;
function Peek() {
  const value = useShop();
  useEffect(() => {
    shop = value;
  });
  return null;
}

const bag = () => shop.cartItems.map((line) => line.variantId);
const picks = () => shop.buyNowLines.map((line) => line.variantId);

function checkout(express: boolean) {
  return (
    <CheckoutForm
      locale="en"
      express={express}
      otpEnabled={false}
      codDeposits={null}
      payments={{ paymob: false, vodafoneNumber: null, instapayAddress: null }}
      shippingLocations={[{ code: "C", nameEn: "Cairo", nameAr: "القاهرة", zone, cities: [{ code: "nasr", nameEn: "Nasr City", nameAr: "مدينة نصر" }] }]}
      savedAddresses={[
        {
          id: 1,
          userId: "u",
          label: "home",
          customLabel: null,
          recipientName: "Test Shopper",
          phone: "01000000000",
          governorateCode: "C",
          cityCode: "nasr",
          city: "Nasr City",
          streetAddress: "1 Test Street",
          building: null,
          floor: null,
          apartment: null,
          landmark: null,
          isDefault: true,
          createdAt: "",
          updatedAt: "",
        },
      ]}
    />
  );
}

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("buy now on the product page", () => {
  it("sits directly above add to bag and picks the chosen size without touching the bag", () => {
    render(
      <ShopProvider>
        <AddProduct product={picked} locale="en" />
        <Peek />
      </ShopProvider>,
    );
    const buy = screen.getByRole("link", { name: "Buy now" });
    expect(buy).toHaveAttribute("href", "/en/checkout?buy=now");
    expect(buy.nextElementSibling).toBe(screen.getByRole("button", { name: "Add to shopping bag" }));

    fireEvent.click(screen.getByRole("button", { name: "M" }));
    fireEvent.click(buy);

    expect(picks()).toEqual(["2-M"]);
    expect(bag()).toEqual([]);
    expect(window.sessionStorage.getItem("scrub-vibe-buy-now")).toContain("2-M");
  });

  it("is not offered for a sold out size", () => {
    const soldOut = { ...picked, colors: [{ ...picked.colors[0], stockBySize: { S: 0, M: 0 } }] };
    render(
      <ShopProvider>
        <AddProduct product={soldOut} locale="en" />
      </ShopProvider>,
    );
    expect(screen.queryByRole("link", { name: "Buy now" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Notify me when available" })).toBeInTheDocument();
  });
});

describe("buy now at checkout", () => {
  function start(express: boolean) {
    const view = render(
      <ShopProvider>
        <Peek />
      </ShopProvider>,
    );
    act(() => shop.addToCart(inBag, { size: "S" }));
    act(() => void shop.startBuyNow([{ product: picked, selection: { size: "M" } }]));
    view.rerender(
      <ShopProvider>
        <Peek />
        {checkout(express)}
      </ShopProvider>,
    );
    return view;
  }

  async function placeOrder() {
    const sent: { buyNow?: boolean; items: unknown[] }[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init: { body: FormData }) => {
        sent.push(JSON.parse(String(init.body.get("order"))));
        return { ok: true, json: async () => ({ orderNumber: "SV-1", trackingToken: "t" }) };
      }),
    );
    await act(async () => void fireEvent.submit(document.querySelector("form")!));
    await waitFor(() => expect(sent).toHaveLength(1));
    return sent[0];
  }

  it("orders only the picked piece and leaves the bag", async () => {
    start(true);
    expect(screen.getByText("Picked pants")).toBeInTheDocument();
    expect(screen.queryByText("Bag top")).not.toBeInTheDocument();

    const order = await placeOrder();

    expect(order.buyNow).toBe(true);
    expect(order.items).toEqual([{ variantId: "2-M", quantity: 1 }]);
    expect(bag()).toEqual(["1-S"]);
    expect(picks()).toEqual([]);
    // Still shows what was bought while the order page opens.
    expect(screen.getByText("Picked pants")).toBeInTheDocument();
  });

  it("can put the pick in the bag and pay for everything", () => {
    start(true);
    fireEvent.click(screen.getByRole("link", { name: "Add it to my bag and pay for everything" }));
    expect(bag()).toEqual(["1-S", "2-M"]);
  });

  it("pays for the bag on an ordinary checkout, then empties it", async () => {
    start(false);
    expect(screen.queryByText("Picked pants")).not.toBeInTheDocument();

    const order = await placeOrder();

    expect(order.buyNow).toBe(false);
    expect(order.items).toEqual([{ variantId: "1-S", quantity: 1 }]);
    expect(bag()).toEqual([]);
  });

  it("does not charge the bag when the pick is gone", () => {
    const view = start(true);
    act(() => shop.clearBuyNow());
    expect(screen.getByRole("heading", { name: "Nothing is picked to buy now" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Check out my bag" })).toHaveAttribute("href", "/en/checkout");
    view.unmount();
  });
});
