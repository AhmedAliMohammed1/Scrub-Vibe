import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AnnouncementBar } from "@/features/cms/announcement-bar";
import { PromoSection } from "@/features/cms/promo-section";
import { mapBannerRow } from "@/features/cms/types";

const active = vi.hoisted(() => ({ getActiveBanners: vi.fn() }));
vi.mock("@/features/cms/repository", () => active);
vi.mock("@/lib/supabase/public", () => ({ createPublicClient: () => ({}) }));
vi.mock("@/lib/supabase/config", () => ({ hasSupabaseEnvironment: () => true }));
vi.mock("next/navigation", () => ({ usePathname: () => "/ar" }));

const banner = (id: number, cta_url: string) =>
  mapBannerRow({ id, type: "announcement", title_en: `Offer ${id}`, title_ar: `عرض ${id}`, cta_text_en: "Shop", cta_url });
const hrefs = () => screen.getAllByRole("link").map((link) => link.getAttribute("href"));

afterEach(cleanup);

describe("banner links keep the shopper's language", () => {
  it("in the single top bar, including a link saved without a language", async () => {
    active.getActiveBanners.mockResolvedValue([banner(1, "/shop")]);
    render(await AnnouncementBar({ locale: "ar" }));
    expect(hrefs()).toEqual(["/ar/shop"]);
  });

  it("in the rotating top bar, leaving outside links alone", async () => {
    active.getActiveBanners.mockResolvedValue([banner(1, "/en/shop?category=female"), banner(2, "https://example.com/sale")]);
    render(await AnnouncementBar({ locale: "ar" }));
    expect(hrefs()).toEqual(["/ar/shop?category=female", "https://example.com/sale"]);
  });

  it("on the promotional banner button", () => {
    render(<PromoSection locale="en" banners={[banner(1, "/shop")]} />);
    expect(hrefs()).toEqual(["/en/shop"]);
  });
});
