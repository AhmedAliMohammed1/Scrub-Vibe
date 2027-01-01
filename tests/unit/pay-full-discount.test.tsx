import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { PayFullBanner } from "@/features/checkout/pay-full-banner";
import { checkoutOrderSchema } from "@/features/checkout/validation";
import { renderOrderPlaced } from "@/features/notifications/email";
import {
  payFullDiscountMinor,
  payFullOffer,
  payFullStatus,
  splitDiscount,
  toCairoInput,
  type PayFullSettings,
} from "@/features/promotions/pay-full";
import { payFullFormSchema } from "@/features/promotions/validation";

const settings = (changes: Partial<PayFullSettings> = {}): PayFullSettings => ({
  enabled: true, percentBp: 500, startsAt: null, endsAt: null, ...changes,
});
const now = new Date("2027-01-10T12:00:00Z");

describe("pay-in-full discount", () => {
  it("takes the percentage off the products, rounded up to a whole pound", () => {
    expect(payFullDiscountMinor(100_000, 500)).toBe(5_000);
    expect(payFullDiscountMinor(95_000, 500)).toBe(4_800); // 47.50 becomes 48
    expect(payFullDiscountMinor(50, 500)).toBe(50); // never more than the products
    expect(payFullDiscountMinor(0, 500)).toBe(0);
  });

  it("runs only while it is on and inside its times", () => {
    expect(payFullStatus(settings(), now)).toBe("active");
    expect(payFullStatus(settings({ enabled: false }), now)).toBe("off");
    expect(payFullStatus(settings({ startsAt: "2027-01-11T00:00:00Z" }), now)).toBe("scheduled");
    expect(payFullStatus(settings({ endsAt: "2027-01-10T12:00:00Z" }), now)).toBe("ended");
    expect(payFullOffer(settings({ endsAt: "2027-01-12T00:00:00Z" }), now)).toEqual({ percentBp: 500, endsAt: "2027-01-12T00:00:00Z" });
    expect(payFullOffer(settings({ enabled: false }), now)).toBeNull();
  });

  it("shows staff the Cairo time of a stored moment", () => {
    expect(toCairoInput("2027-01-10T21:59:00Z")).toBe("2027-01-10T23:59");
    expect(toCairoInput(null)).toBe("");
  });

  it("splits an order's discount between the code and paying in full", () => {
    expect(splitDiscount({ discount_minor: 15_000, pay_full_discount_minor: 5_000 })).toEqual({ codeMinor: 10_000, payFullMinor: 5_000 });
    expect(splitDiscount({ discount_minor: 10_000 })).toEqual({ codeMinor: 10_000, payFullMinor: 0 });
  });

  it("gives the order email one line for the code and one for paying in full", () => {
    const { html } = renderOrderPlaced({
      order_number: "SV-TEST", customer_name: "Mona", email: "mona@example.test", payment_method: "instapay",
      subtotal_minor: 100_000, shipping_minor: 6_000, discount_minor: 14_500, discount_code: "SAVE10",
      pay_full_discount_minor: 4_500, total_minor: 91_500, items: [],
    }, "en");
    expect(html).toContain("Discount (SAVE10)");
    expect(html).toContain("Pay-in-full discount");
    expect(html).toContain("100.00");
    expect(html).toContain("45.00");
  });

  it("checks what staff type", () => {
    expect(payFullFormSchema.safeParse({ percent: "5", startsAt: "", endsAt: "" }).success).toBe(true);
    expect(payFullFormSchema.safeParse({ percent: "60", startsAt: "", endsAt: "" }).success).toBe(false);
    expect(payFullFormSchema.safeParse({ percent: "5", startsAt: "2027-01-10T10:00", endsAt: "2027-01-10T09:00" }).success).toBe(false);
  });

  it("does not accept a negative amount from the checkout", () => {
    expect(checkoutOrderSchema.shape.payFullDiscountMinor.safeParse(-1).success).toBe(false);
    expect(checkoutOrderSchema.shape.payFullDiscountMinor.parse(undefined)).toBe(0);
  });

  it("offers one tap to pay in full, and says when it is applied", () => {
    const onPayInFull = vi.fn();
    const offer = { percentBp: 500, endsAt: "2027-01-12T21:59:00Z" };
    const view = render(<PayFullBanner locale="en" offer={offer} savingMinor={5_000} applied={false} onPayInFull={onPayInFull} />);
    expect(screen.getByText(/Pay in full and save/)).toBeTruthy();
    expect(screen.getByText(/Offer ends/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Pay in full" }));
    expect(onPayInFull).toHaveBeenCalledOnce();

    view.rerender(<PayFullBanner locale="ar" offer={offer} savingMinor={5_000} applied onPayInFull={onPayInFull} />);
    expect(screen.getByText(/وفّرت/)).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
  });
});
