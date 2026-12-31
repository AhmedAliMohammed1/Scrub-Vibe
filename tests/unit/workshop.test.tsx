import { beforeEach, describe, expect, it, vi } from "vitest";

const rpc = vi.hoisted(() => vi.fn());
const guard = vi.hoisted(() => vi.fn());
const items = vi.hoisted(() => vi.fn());
const redirect = vi.hoisted(() => vi.fn((url: string) => {
  throw new Error(`redirect:${url}`);
}));
vi.mock("@/server/auth/roles", () => ({ requireRoles: guard }));
vi.mock("next/navigation", () => ({ redirect }));
vi.mock("@/lib/revalidate-storefront", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({ from: () => ({ select: () => ({ eq: items }) }) }),
}));

import { inspectAction, madeAction, orderCameBackAction, orderMadeAction } from "../../apps/admin/src/features/workshop/actions";
import { workshopError } from "../../apps/admin/src/features/workshop/labels";

const orderId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const form = (entries: Record<string, string>) => {
  const data = new FormData();
  Object.entries({ locale: "en", ...entries }).forEach(([name, value]) => data.set(name, value));
  return data;
};
/** Where an action sent the person, with its message. */
async function outcome(run: Promise<unknown>) {
  const message = await run.then(() => "", (error: Error) => error.message);
  const url = new URL(message.replace("redirect:", ""), "http://admin.test");
  return { path: url.pathname, error: url.searchParams.get("error"), done: url.searchParams.get("done") ?? url.searchParams.get("success") };
}

beforeEach(() => {
  vi.clearAllMocks();
  guard.mockResolvedValue({ supabase: { rpc } });
  rpc.mockResolvedValue({ data: { toOrders: 2, toStock: 1 }, error: null });
});

describe("recording what the workshop made", () => {
  it("sends the pieces and the money paid in piasters", async () => {
    const result = await outcome(madeAction(form({ variantId: "5", quantity: "3", seen: "2", paid: "١٬٥٠٠", account: "instapay" })));
    expect(rpc).toHaveBeenCalledWith("workshop_made", { p_variant_id: 5, p_quantity: 3, p_paid_minor: 150000, p_account: "instapay", p_seen_needed: 2 });
    expect(result.done).toBe("Recorded: 2 for waiting orders, 1 to stock.");
  });

  it.each<Record<string, string>>([{ quantity: "0" }, { quantity: "2.5" }, { quantity: "3", paid: "abc" }])("refuses %o without recording", async (entries) => {
    const result = await outcome(madeAction(form({ variantId: "5", ...entries })));
    expect(result.error).toBeTruthy();
    expect(rpc).not.toHaveBeenCalled();
  });

  it("makes exactly what one order is still missing, counting repeated sizes together", async () => {
    items.mockResolvedValue({
      data: [
        { variant_id: 7, quantity: 2, allocated: 1 },
        { variant_id: 7, quantity: 1, allocated: 0 },
        { variant_id: 8, quantity: 1, allocated: 1 },
      ],
      error: null,
    });
    await outcome(orderMadeAction(form({ orderId })));
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(rpc).toHaveBeenCalledWith("workshop_made", { p_variant_id: 7, p_quantity: 2, p_source: "order", p_ref: orderId });
  });
});

describe("checking a piece that came back", () => {
  it("puts them all back with one tap", async () => {
    await outcome(inspectAction(form({ id: "4", quantity: "3", verdict: "good" })));
    expect(rpc).toHaveBeenCalledWith("inspect_returned", expect.objectContaining({ p_id: 4, p_good: 3, p_bad: 0 }));
  });

  it("splits the good ones from the faulty ones", async () => {
    await outcome(inspectAction(form({ id: "4", quantity: "3", verdict: "problem", bad: "1", problem: "stain" })));
    expect(rpc).toHaveBeenCalledWith("inspect_returned", expect.objectContaining({ p_good: 2, p_bad: 1, p_problem: "stain" }));
  });

  it.each<Record<string, string>>([{ problem: "" }, { problem: "made-up" }, { problem: "stain", bad: "9" }])("refuses %o", async (entries) => {
    const result = await outcome(inspectAction(form({ id: "4", quantity: "3", verdict: "problem", ...entries })));
    expect(result.error).toBeTruthy();
    expect(rpc).not.toHaveBeenCalled();
  });

  it("needs a reason before an order is marked as come back", async () => {
    const result = await outcome(orderCameBackAction(form({ orderId, reason: "" })));
    expect(result.error).toBeTruthy();
    expect(rpc).not.toHaveBeenCalled();
    await outcome(orderCameBackAction(form({ orderId, reason: "refused" })));
    expect(rpc).toHaveBeenCalledWith("order_came_back", { p_order_id: orderId, p_reason: "refused", p_note: undefined });
  });

  it("needs a staff role", async () => {
    guard.mockRejectedValue(new Error("Forbidden"));
    await expect(inspectAction(form({ id: "4", quantity: "1", verdict: "good" }))).rejects.toThrow("Forbidden");
    expect(rpc).not.toHaveBeenCalled();
  });

  it("explains database refusals in the screen's language", () => {
    expect(workshopError("ALREADY_INSPECTED", "ar")).toContain("اتفحصت");
    expect(workshopError("something unexpected", "en")).toBe("It did not save. Try again.");
  });
});
