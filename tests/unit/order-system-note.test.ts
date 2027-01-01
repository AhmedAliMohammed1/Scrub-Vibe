import { describe, expect, it } from "vitest";
import { systemNote } from "@/features/orders/system-note";

describe("order history notes", () => {
  it("shows the database's own notes in the customer's language", () => {
    expect(systemNote("Order created after phone verification", true)).toBe("تم استلام الطلب");
    expect(systemNote("Payment confirmed by Paymob webhook", false)).toBe("Card payment received");
  });

  it("translates the note that names a discount code", () => {
    // Exactly what concat_ws in create_promotional_order produces.
    const note = "COD deposit submitted for review · Discount  · SAVE10 ·  applied";
    expect(systemNote(note, true)).toBe("تم إرسال المقدم وبانتظار المراجعة · تم تطبيق كود الخصم SAVE10");
    expect(systemNote(note, false)).toBe("Deposit sent, waiting to be checked · Discount code SAVE10 applied");
  });

  it("leaves what staff typed as written", () => {
    expect(systemNote("Called the customer", true)).toBe("Called the customer");
    expect(systemNote("Gave them a · Discount  · SAVE10 ·  applied", true)).toBe("Gave them a · Discount  · SAVE10 ·  applied");
  });
});
