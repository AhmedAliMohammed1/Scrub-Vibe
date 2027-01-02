import { describe, expect, it } from "vitest";
import { checkoutOrderSchema } from "@/features/checkout/validation";
import { shownStatus, orderStatusWords } from "@/features/orders/status-words";
import { systemNote } from "@/features/orders/system-note";

const order = {
  verificationToken: "",
  locale: "en",
  customerName: "Mona Ali",
  email: "",
  phone: "01012345678",
  governorateCode: "cairo",
  cityCode: "nasr_city",
  city: "Nasr City",
  streetAddress: "12 Example Street",
  building: "",
  floor: "",
  apartment: "",
  landmark: "",
  customerNotes: "",
  paymentMethod: "cod",
  codDepositMethod: "",
  items: [{ variantId: "1", quantity: 1 }],
};

describe("cash on delivery with no deposit", () => {
  it("still asks how the deposit was paid unless the order has none", () => {
    expect(checkoutOrderSchema.safeParse(order).success).toBe(false);
    const result = checkoutOrderSchema.safeParse({ ...order, codWithoutDeposit: true });
    expect(result.success && result.data.codWithoutDeposit).toBe(true);
  });

  it("calls an unconfirmed order that, not a payment check", () => {
    expect(orderStatusWords(shownStatus("payment_review", "cod_due"), true)).toBe("بانتظار التأكيد");
    expect(shownStatus("payment_review", "proof_submitted")).toBe("payment_review");
    expect(shownStatus("confirmed", "cod_due")).toBe("confirmed");
  });

  it("writes its history note in the customer's language", () => {
    expect(systemNote("Cash on delivery order, no deposit", true)).toBe("تم استلام الطلب، والدفع عند الاستلام");
  });
});
