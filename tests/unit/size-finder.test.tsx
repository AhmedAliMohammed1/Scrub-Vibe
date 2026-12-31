import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { SizeFinder } from "@/components/store/size-finder";
import { DEFAULT_SIZE_CHARTS, recommendSize } from "@/features/catalog/size-guide";

const show = (weightKg: number) =>
  render(
    <SizeFinder
      locale="en"
      audience="women"
      unit="cm"
      inputs={{ weightKg: { text: String(weightKg), unit: "cm" } }}
      preference="regular"
      result={recommendSize(DEFAULT_SIZE_CHARTS.women, { preference: "regular", weightKg }, "women")}
      productTitle="Set"
      soldHere
      onChange={() => {}}
      onPreference={() => {}}
      onShowHelp={() => {}}
    />,
  );

describe("the explanation under the size finder", () => {
  it("is left out when there is nothing to say", () => {
    show(66);
    expect(screen.queryByRole("region", { name: "Why this size" })).toBeNull();
  });

  it("shows when the next size is also reasonable", () => {
    show(61);
    expect(screen.getByRole("region", { name: "Why this size" }).textContent).toContain("take L");
  });
});
