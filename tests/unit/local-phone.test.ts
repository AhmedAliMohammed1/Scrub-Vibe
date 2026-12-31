import { describe, expect, it } from "vitest";
import { toLocalPhone } from "@/features/checkout/validation";

describe("transfer number shown to shoppers", () => {
  it("shows an Egyptian mobile the way wallet apps expect it", () => {
    for (const written of ["+201096733209", "00201096733209", "201096733209", "01096733209", "+20 109 673 3209"]) {
      expect(toLocalPhone(written)).toBe("01096733209");
    }
  });

  it("leaves addresses and foreign numbers as written", () => {
    expect(toLocalPhone("scrubvibe@instapay")).toBe("scrubvibe@instapay");
    expect(toLocalPhone("pay01096733209@instapay")).toBe("pay01096733209@instapay");
    expect(toLocalPhone("+4915112345678")).toBe("+4915112345678");
  });
});
