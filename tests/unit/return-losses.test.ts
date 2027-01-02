import { describe, expect, it } from "vitest";
import { returnCharge } from "../../apps/admin/src/features/money/format";

describe("the courier charge filled in on a return", () => {
  const item = (amount: number | null, paidToCourier: boolean) => ({ amount, paidToCourier });

  it("adds only what the courier takes", () => {
    expect(returnCharge([item(3_000, true), item(1_000, true), item(20_000, false)], 8_500)).toBe(4_000);
  });

  it("uses the order's own delivery fee for an item with no fixed price", () => {
    expect(returnCharge([item(null, true), item(null, false)], 8_500)).toBe(8_500);
  });

  it("is nothing when no item goes to the courier", () => {
    expect(returnCharge([item(20_000, false)], 8_500)).toBe(0);
    expect(returnCharge([], 8_500)).toBe(0);
  });
});
