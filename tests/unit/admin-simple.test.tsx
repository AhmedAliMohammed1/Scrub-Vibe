import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const rpc = vi.hoisted(() => vi.fn());
const guard = vi.hoisted(() => vi.fn());
vi.mock("@/server/auth/roles", () => ({ requireRoles: guard }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));
vi.mock("@/features/orders/admin-actions", () => ({ updateOrderAction: vi.fn() }));
vi.mock("@/features/workshop/actions", () => ({ orderMadeAction: vi.fn(), orderCameBackAction: vi.fn() }));

import { adjustStockAction } from "../../apps/admin/src/features/admin/actions";
import { ProductEditForm, type ProductEditDetails } from "../../apps/admin/src/features/admin/product-edit-form";
import { catalogueMetrics, type AdminProduct } from "../../apps/admin/src/features/admin/product-list";
import { orderLabel } from "../../apps/admin/src/features/orders/labels";
import { NextStep, type NextStepOrder } from "../../apps/admin/src/features/orders/next-step";

const idle = { status: "idle" as const };
const stock = (entries: Record<string, string>) => {
  const form = new FormData();
  Object.entries({ locale: "en", ...entries }).forEach(([name, value]) => form.set(name, value));
  return form;
};

const order: NextStepOrder = {
  id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  status: "confirmed",
  payment_status: "paid",
  payment_method: "instapay",
  courier: null,
  shipment_number: null,
  tracking_url: null,
  payment_proofs: [],
  order_items: [{ quantity: 2, allocated: 2 }],
};
const show = (changes: Partial<NextStepOrder>) =>
  render(<NextStep order={{ ...order, ...changes }} locale="en" filter="" page={1} />);
const sent = (name: string) => document.querySelector<HTMLInputElement>(`input[name="${name}"]`)?.value;

afterEach(cleanup);
beforeEach(() => {
  vi.clearAllMocks();
  guard.mockResolvedValue({ supabase: { rpc } });
  rpc.mockResolvedValue({ error: null });
});

describe("saving a product's stock in one go", () => {
  it("writes only the sizes that were changed", async () => {
    const result = await adjustStockAction(idle, stock({ was_1: "10", stock_1: "10", was_2: "10", stock_2: "4" }));
    expect(result.status).toBe("success");
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(rpc).toHaveBeenCalledWith("admin_adjust_inventory", expect.objectContaining({ p_variant_id: 2, p_new_on_hand: 4 }));
  });

  it.each(["-1", "2.5", "", "many"])("refuses %s before touching the database", async (value) => {
    const result = await adjustStockAction(idle, stock({ was_1: "10", stock_1: value }));
    expect(result.status).toBe("error");
    expect(rpc).not.toHaveBeenCalled();
  });

  it("says so when a size could not be saved", async () => {
    rpc.mockResolvedValue({ error: { message: "Stock cannot be lower than reserved quantity" } });
    const result = await adjustStockAction(idle, stock({ was_1: "10", stock_1: "1" }));
    expect(result.status).toBe("error");
  });

  it("requires a staff role", async () => {
    guard.mockRejectedValue(new Error("Forbidden"));
    await expect(adjustStockAction(idle, stock({ was_1: "1", stock_1: "2" }))).rejects.toThrow("Forbidden");
    expect(rpc).not.toHaveBeenCalled();
  });
});

describe("the next step on an order", () => {
  it("asks for a yes or no while a receipt is waiting", () => {
    show({ status: "payment_review", payment_status: "proof_submitted", payment_proofs: [{ status: "pending" }] });
    expect(screen.getByRole("button", { name: "Yes, approve receipt" })).toHaveAttribute("value", "approved");
    expect(screen.getByRole("button", { name: "No, reject receipt" })).toHaveAttribute("value", "rejected");
  });

  it("moves a confirmed order to packing and keeps the payment as it was", () => {
    show({});
    expect(screen.getByRole("button", { name: "Start packing" })).toBeInTheDocument();
    expect([sent("status"), sent("paymentStatus")]).toEqual(["processing", "paid"]);
  });

  it("requires a shipment number before marking as sent", () => {
    show({ status: "processing" });
    expect(screen.getByLabelText("Shipment number")).toBeRequired();
    expect(sent("status")).toBe("shipped");
  });

  it("records the cash when a delivery is paid at the door", () => {
    show({ status: "shipped", payment_method: "cod", payment_status: "cod_due", shipment_number: "A1" });
    expect(screen.getByRole("button", { name: "Delivered and cash collected" })).toBeInTheDocument();
    expect([sent("status"), sent("paymentStatus"), sent("shipmentNumber")]).toEqual(["delivered", "cod_collected", "A1"]);
  });

  it("asks for the missing pieces to be made before anything is sent", () => {
    show({ order_items: [{ quantity: 3, allocated: 1 }, { quantity: 1, allocated: 0 }] });
    expect(screen.getByText(/Waiting for 3 to be made/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Made" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Start packing" })).not.toBeInTheDocument();
  });

  it.each(["shipped", "out_for_delivery", "delivered"])("asks why when a %s order comes back", (status) => {
    show({ status, shipment_number: "A1" });
    expect(screen.getByText("Did the order come back?")).toBeInTheDocument();
    expect(document.querySelectorAll('input[type="radio"][name="reason"]')).toHaveLength(8);
    expect(document.querySelector('input[name="reason"]')).toBeRequired();
  });

  it.each(["cancelled", "returned", "awaiting_payment"])("offers no button for a %s order", (status) => {
    show({ status, payment_status: "pending" });
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });
});

describe("status names", () => {
  it("uses everyday words in both languages", () => {
    expect(orderLabel("cod_due", "en")).toBe("Collect on delivery");
    expect(orderLabel("ready_to_ship", "ar")).toBe("جاهز للشحن");
    expect(orderLabel("something_new", "en")).toBe("something new");
  });
});

describe("low stock and shelf value", () => {
  const product = (status: string, variants: [boolean, number][]) =>
    ({
      status,
      base_price_minor: 100,
      product_variants: variants.map(([is_active, on_hand], id) => ({
        id,
        is_active,
        inventory: { on_hand, reserved: 0, low_stock_threshold: 3 },
      })),
    }) as unknown as AdminProduct;

  it("counts only sizes that are on sale", () => {
    const metrics = catalogueMetrics([product("active", [[true, 10], [false, 500], [false, 0]])]);
    expect(metrics.retailValue).toBe(1000);
    expect(metrics.lowStockVariants).toBe(0);
  });

  it("does not ask anyone to restock an archived product", () => {
    expect(catalogueMetrics([product("archived", [[true, 0]])]).lowStockVariants).toBe(0);
    expect(catalogueMetrics([product("active", [[true, 0]])]).lowStockVariants).toBe(1);
  });
});

describe("editing a product", () => {
  const value = (id: number, code: string, label: string) => ({
    id, code, label_en: label, label_ar: label, swatch_hex: "#111111", position: id,
  });
  const variant = (id: number, is_active: boolean, colour: number, size: number) => ({
    id, sku: `SKU-${id}`, is_active,
    product_variant_values: [{ option_value_id: colour }, { option_value_id: size }],
    inventory: { on_hand: 5, reserved: 0, low_stock_threshold: 3 },
  });
  const product: ProductEditDetails = {
    id: 1, slug: "set", status: "active", gender: "women", material: null, fit: null,
    base_price_minor: 85000, compare_at_price_minor: null, cost_minor: null,
    cod_deposit_minor: 30000, category_id: 1,
    product_translations: [{ locale: "en", title: "Set", description: null }, { locale: "ar", title: "طقم", description: null }],
    product_images: [],
    product_options: [
      { id: 1, code: "color", name_en: "Colour", name_ar: "اللون", product_option_values: [value(1, "navy", "Navy"), value(2, "teal", "Teal")] },
      { id: 2, code: "size", name_en: "Size", name_ar: "المقاس", product_option_values: [value(3, "m", "M"), value(4, "2xl", "2XL")] },
    ],
    product_variants: [variant(1, true, 1, 3), variant(2, false, 1, 4), variant(3, false, 2, 3), variant(4, false, 2, 4)],
  };

  it("does not bring removed colours and sizes back on the next save", () => {
    // jsdom has no DataTransfer, which the photo picker uses.
    vi.stubGlobal("DataTransfer", class { items = { add: vi.fn() }; files = null; });
    const { container } = render(<ProductEditForm product={product} categories={[]} locale="en" />);
    const sent = (name: string) => container.querySelector<HTMLInputElement>(`input[name="${name}"]`)!.value;
    expect((JSON.parse(sent("colours")) as { code: string }[]).map((colour) => colour.code)).toEqual(["navy"]);
    expect(sent("sizes")).toBe("M");
  });
});
