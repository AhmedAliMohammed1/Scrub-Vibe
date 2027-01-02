import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const rpc = vi.hoisted(() => vi.fn());
const guard = vi.hoisted(() => vi.fn());
const go = vi.hoisted(() => vi.fn());
vi.mock("@/server/auth/roles", () => ({ requireRoles: guard }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: go }));
vi.mock("@/lib/revalidate-storefront", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/features/orders/admin-actions", () => ({ updateOrderAction: vi.fn() }));

import type { NextStepOrder } from "../../apps/admin/src/features/orders/next-step";
import { orderStage } from "../../apps/admin/src/features/orders/order-progress";
import { OrderTools } from "../../apps/admin/src/features/orders/order-tools";
import { recordReturnAction } from "../../apps/admin/src/features/orders/return-actions";
import { ReturnForm, type ReturnLine, type ReturnMode } from "../../apps/admin/src/features/orders/return-form";

const id = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const lines: ReturnLine[] = [
  { id: 1, title: "Design 1", detail: "Navy, M", left: 2, unitMinor: 95000 },
  { id: 2, title: "Design 2", detail: "Black, L", left: 1, unitMinor: 125000 },
];
const show = (changes: { mode?: ReturnMode; canMoney?: boolean; open?: boolean } = {}) =>
  render(
    <ReturnForm locale="en" orderId={id} filter="" page={1} mode={changes.mode ?? "pieces"} lines={lines}
      canMoney={changes.canMoney ?? true} paid={315000} refunded={0} courierBack={0} lockedAccount={null}
      open={changes.open} title="Did the customer send something back?" hint="" />,
  );
const record = () => fireEvent.submit(document.querySelector("form")!);
const value = (name: string) => document.querySelector<HTMLInputElement>(`input[type="hidden"][name="${name}"]`)?.value;

afterEach(cleanup);
beforeEach(() => {
  vi.clearAllMocks();
  guard.mockResolvedValue({ supabase: { rpc } });
  rpc.mockResolvedValue({ error: null });
});

describe("the return form", () => {
  it("guesses nothing and says what is missing", () => {
    show();
    for (const radio of screen.getAllByRole("radio")) expect(radio).not.toBeChecked();
    record();
    expect(screen.getByRole("alert")).toHaveTextContent("Choose the piece that came back.");
    expect(screen.getByRole("alert")).toHaveTextContent("Say what happened with the money.");
  });

  it("never counts more pieces than the customer has", () => {
    show();
    const more = screen.getAllByRole("button", { name: "One more" })[1]!;
    fireEvent.click(more);
    expect(more).toBeDisabled();
    expect(value("qty-2")).toBe("1");
  });

  it("selects everything in one press and says what the order becomes", () => {
    show();
    fireEvent.click(screen.getByRole("button", { name: "Everything came back" }));
    expect([value("qty-1"), value("qty-2")]).toEqual(["2", "1"]);
    expect(screen.getByText("3 of 3 pieces came back. The order becomes “Returned”.")).toBeInTheDocument();
  });

  it("asks why, and will not take more money than was paid", () => {
    show();
    fireEvent.click(screen.getAllByRole("button", { name: "One more" })[0]!);
    fireEvent.click(screen.getByRole("radio", { name: /I gave money back/ }));
    fireEvent.change(screen.getByLabelText("Amount given back (EGP)"), { target: { value: "4000" } });
    record();
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("Choose why it came back.");
    expect(alert).toHaveTextContent("At most");
    expect(alert).toHaveTextContent("Choose where you paid it from.");
  });

  it("fills the amount from the pieces that came back", () => {
    show();
    fireEvent.click(screen.getAllByRole("button", { name: "One more" })[0]!);
    fireEvent.click(screen.getByRole("radio", { name: /I gave money back/ }));
    fireEvent.click(screen.getByRole("button", { name: /Value of the pieces/ }));
    expect(screen.getByLabelText("Amount given back (EGP)")).toHaveValue("950");
  });

  it("does not close a return by an empty “nothing to give back”", () => {
    show();
    fireEvent.click(screen.getByRole("radio", { name: /Nothing to give back/ }));
    record();
    expect(screen.getByRole("alert")).toHaveTextContent("Choose the piece that came back.");
  });

  it("brings an undelivered parcel back whole", () => {
    show({ mode: "parcel" });
    expect([value("qty-1"), value("qty-2")]).toEqual(["2", "1"]);
    expect(screen.queryByRole("button", { name: "One more" })).not.toBeInTheDocument();
  });

  it("shows support no money fields", () => {
    show({ canMoney: false });
    expect(screen.queryByText("What happened with the money?")).not.toBeInTheDocument();
    expect(screen.getByText("An admin records the money after you record the pieces.")).toBeInTheDocument();
  });
});

describe("recording a return", () => {
  const data = (entries: Record<string, string>) => {
    const form = new FormData();
    Object.entries({ locale: "en", orderId: id, money: "later", ...entries }).forEach(([name, entry]) => form.set(name, entry));
    return form;
  };
  const idle = { status: "idle" as const };

  it("sends only the pieces chosen, with the amount in piasters", async () => {
    await recordReturnAction(idle, data({ "qty-1": "1", "qty-2": "0", reason: "size", money: "refunded", amount: "٩٥٠", account: "cash" }));
    expect(rpc).toHaveBeenCalledWith("order_record_return", expect.objectContaining({ p_items: [{ id: 1, quantity: 1 }], p_refund: 95000, p_account: "cash", p_courier: 0 }));
    expect(go).toHaveBeenCalled();
  });

  it.each([
    [{ money: "refunded", amount: "abc" }, "Type the amount you gave back."],
    [{ "qty-1": "1.5" }, "The order changed after this screen opened. Refresh the page."],
    [{ courier: "x" }, "Type the courier charge as a number."],
  ])("stops %o before the database", async (entries, message) => {
    expect(await recordReturnAction(idle, data(entries))).toEqual({ status: "error", message });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("explains a refusal from the database", async () => {
    rpc.mockResolvedValue({ error: { message: "REFUND_TOO_BIG" } });
    expect(await recordReturnAction(idle, data({ money: "refunded", amount: "1", account: "cash" }))).toEqual({ status: "error", message: "That is more than the customer paid." });
    expect(go).not.toHaveBeenCalled();
  });
});

describe("tracking and corrections", () => {
  const order: NextStepOrder = {
    id, status: "delivered", payment_status: "cod_collected", payment_method: "cod", courier: "bosta",
    shipment_number: "A1", tracking_url: null, updated_at: "2027-01-02T10:00:00+00:00", payment_proofs: [], order_items: [{ quantity: 1, allocated: 1 }],
  };
  const tools = (changes: Partial<NextStepOrder> = {}) =>
    render(<OrderTools order={{ ...order, ...changes }} locale="en" filter="" page={1} details="" />);

  it("has no free status or payment lists", () => {
    tools();
    expect(document.querySelector("select")).not.toBeInTheDocument();
    // Every save says which version of the order the screen showed.
    for (const form of document.querySelectorAll("form")) expect(form.querySelector('input[name="seen"]')).toHaveValue("2027-01-02T10:00:00+00:00");
    expect(screen.queryByText("Cancel this order")).not.toBeInTheDocument();
    expect(document.querySelector('input[name="paymentStatus"][value="refunded"]')).not.toBeInTheDocument();
  });

  it("offers cancelling only before the parcel leaves", () => {
    tools({ status: "processing", payment_status: "cod_due", shipment_number: null });
    expect(screen.getByText("Cancel this order")).toBeInTheDocument();
  });

  it("shows how far an order got", () => {
    expect(orderStage("processing", false, false)).toEqual({ done: 1, current: 1 });
    expect(orderStage("delivered", true, true)).toEqual({ done: 4, current: -1 });
    expect(orderStage("returned", true, false)).toEqual({ done: 3, current: -1 });
  });
});

describe("a hand-over marked by mistake", () => {
  it("can be undone when there was no courier", () => {
    render(
      <OrderTools order={{ id, status: "delivered", payment_status: "cod_collected", payment_method: "cod", courier: null, shipment_number: null,
        tracking_url: null, updated_at: "2027-01-02T10:00:00+00:00", payment_proofs: [], order_items: [{ quantity: 1, allocated: 1 }] }} locale="en" filter="" page={1} details="" />,
    );
    const form = screen.getByRole("button", { name: "Not handed over: go back to packing" }).closest("form")!;
    const sent = (name: string) => form.querySelector<HTMLInputElement>(`input[name="${name}"]`)?.value;
    expect([sent("status"), sent("paymentStatus")]).toEqual(["processing", "cod_due"]);
  });
});
