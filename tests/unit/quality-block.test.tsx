import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { PromoSection } from "@/features/cms/promo-section";
import { splitBody } from "@/features/cms/quality";

describe("quality and warranty block", () => {
  it("turns dashed lines into points and keeps the rest as text", () => {
    expect(splitBody("Hello\r\n\n- one\n✓ two\nbye")).toEqual({ paragraphs: ["Hello", "bye"], points: ["one", "two"] });
    expect(splitBody(null)).toEqual({ paragraphs: [], points: [] });
  });

  it("shows the warranty wording and links when staff have written nothing", () => {
    render(<PromoSection locale="ar" banners={[]} />);
    expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent("وضمان في ضهرك");
    expect(screen.getAllByRole("listitem")).toHaveLength(4);
    expect(screen.getByRole("link", { name: "تفاصيل الضمان" })).toHaveAttribute("href", "/ar/help/returns");
  });
});
