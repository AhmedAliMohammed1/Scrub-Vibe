import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { fromMinor, money, toMinor } from "../../apps/admin/src/features/money/format";
import { resolvePeriod } from "../../apps/admin/src/features/money/period";

describe("what is typed into a money box", () => {
  it("reads pounds and piasters exactly", () => {
    expect(toMinor("580")).toBe(58_000);
    expect(toMinor("0.1")).toBe(10);
    expect(toMinor("19.99")).toBe(1_999);
    expect(toMinor(" 4,200 ")).toBe(420_000);
  });

  it("accepts Arabic digits and separators", () => {
    expect(toMinor("٥٨٠")).toBe(58_000);
    expect(toMinor("١٠٬٥٠٠٫٥")).toBe(1_050_050);
    expect(toMinor("۲۵")).toBe(2_500);
  });

  it("refuses anything that is not an amount", () => {
    for (const bad of ["", "-5", "12.345", "1e3", "abc", "5 ج.م", "999999999999"]) expect(toMinor(bad)).toBeNull();
  });

  it("goes back to the box unchanged", () => {
    expect(fromMinor(1_999)).toBe("19.99");
    expect(fromMinor(null)).toBe("");
  });

  it("shows piasters only when there are any", () => {
    expect(money(58_000, "en")).toContain("580");
    expect(money(58_000, "en")).not.toContain(".00");
    expect(money(1_999, "en")).toContain("19.99");
  });
});

describe("periods", () => {
  const today = "2027-03-15";
  const start = "2027-01-01";

  it("defaults to the current month", () => {
    expect(resolvePeriod({}, today, start)).toEqual({ name: "month", from: "2027-03-01", to: "2027-03-31" });
  });

  it("finds last month across a year end", () => {
    expect(resolvePeriod({ period: "last" }, "2028-01-05", start)).toEqual({ name: "last", from: "2027-12-01", to: "2027-12-31" });
  });

  it("covers the year and all time", () => {
    expect(resolvePeriod({ period: "year" }, today, start)).toMatchObject({ from: "2027-01-01", to: "2027-12-31" });
    expect(resolvePeriod({ period: "all" }, today, start)).toMatchObject({ from: start, to: today });
    expect(resolvePeriod({ period: "all" }, "2026-12-31", start)).toMatchObject({ from: start, to: start });
  });

  it("puts typed dates in order and ignores nonsense", () => {
    expect(resolvePeriod({ period: "custom", from: "2027-02-10", to: "2027-02-01" }, today, start)).toMatchObject({ from: "2027-02-01", to: "2027-02-10" });
    expect(resolvePeriod({ period: "custom", from: "soon" }, today, start).name).toBe("month");
    expect(resolvePeriod({ period: "forever" }, today, start).name).toBe("month");
  });
});

describe("the money book's database rules", () => {
  const sql = readFileSync(resolve(process.cwd(), "supabase/migrations/20261231235000_money_book.sql"), "utf8");

  it("keeps the product cost away from shoppers", () => {
    expect(sql).toContain("revoke all on public.product_costs from public, anon, authenticated;");
    expect(sql).toContain("update public.products set cost_minor = null where cost_minor is not null;");
  });

  it("checks the admin role in every function the screens call", () => {
    const functions = sql.split(/^create function public\./m).slice(1);
    expect(functions.length).toBeGreaterThanOrEqual(13);
    for (const body of functions) expect(body.slice(0, body.indexOf("$$;"))).toContain("perform private.money_guard();");
  });
});
