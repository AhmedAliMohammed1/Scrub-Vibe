import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { HeroImageCard } from "../../apps/admin/src/features/cms/hero-image-card";
import { HeroCarousel } from "@/features/cms/hero-carousel";
import { mapBannerRow, toDateTimeInput } from "@/features/cms/types";

vi.mock("@/features/cms/actions", () => ({ saveHeroImageAction: vi.fn(), toggleBannerAction: vi.fn() }));

afterEach(cleanup);

const banner = (changes: Record<string, unknown> = {}) =>
  mapBannerRow({ id: 1, type: "hero", title_en: "Old headline", title_ar: "قديم", image_path: "banners/a.webp", ...changes });

describe("home page photo editor", () => {
  it("follows headlines saved elsewhere instead of writing the old ones back", () => {
    const view = render(<HeroImageCard locale="en" banner={banner()} />);
    view.rerender(<HeroImageCard locale="en" banner={banner({ title_en: "New headline" })} />);
    expect(screen.getByDisplayValue("New headline")).toBeTruthy();
  });

  it("shows the photo only when there is no headline", () => {
    window.matchMedia = vi.fn().mockReturnValue({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() });
    render(<HeroCarousel locale="en" banners={[banner({ title_en: "", title_ar: "", subtitle_en: "Leftover line" })]} />);
    expect(screen.queryByText("Leftover line")).toBeNull();
    expect(screen.getByRole("link").getAttribute("href")).toBe("/en/shop");
  });

  it("keeps a saved schedule unchanged when the form is saved again", () => {
    const saved = "2027-03-04T12:30:00.000Z";
    expect(new Date(toDateTimeInput(saved)).toISOString()).toBe(saved);
  });
});
