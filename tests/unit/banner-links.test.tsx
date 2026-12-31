import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AnnouncementBar } from "@/features/cms/announcement-bar";
import { PromoSection } from "@/features/cms/promo-section";
import { localizeBannerUrl, mapBannerRow } from "@/features/cms/types";

const active = vi.hoisted(() => ({ getActiveBanners: vi.fn() }));
vi.mock("@/features/cms/repository", () => active);
vi.mock("@/lib/supabase/public", () => ({ createPublicClient: () => ({}) }));
vi.mock("@/lib/supabase/config", () => ({ hasSupabaseEnvironment: () => true }));
vi.mock("next/navigation", () => ({ usePathname: () => "/ar" }));

const banner = (id: number, cta_url: string) =>
  mapBannerRow({ id, type: "announcement", title_en: `Offer ${id}`, title_ar: `عرض ${id}`, cta_text_en: "Shop", cta_url });
const hrefs = () => screen.getAllByRole("link").map((link) => link.getAttribute("href"));

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
});

describe("a pasted full address of the shop", () => {
  it("follows the shopper's language, keeping the rest of the link", () => {
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://shop.example.com/");
    expect(localizeBannerUrl("https://shop.example.com/en/shop?category=new#top", "ar")).toBe("/ar/shop?category=new#top");
    expect(localizeBannerUrl("https://shop.example.com", "en")).toBe("/en");
  });

  it("is recognised from the address Vercel supplies, even if another setting is not valid", () => {
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "not an address");
    vi.stubEnv("NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL", "shop.example.com");
    expect(localizeBannerUrl("https://shop.example.com/en/shop", "ar")).toBe("/ar/shop");
  });

  it("is left alone when it is another site or only looks like this one", () => {
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://shop.example.com");
    for (const url of ["https://other.example.com/en/shop", "https://shop.example.com.evil.test/en", "https://shop.example.com//evil.test"]) {
      expect(localizeBannerUrl(url, "ar")).toBe(url);
    }
  });

  it("is left alone when the shop's address is not set or not valid", () => {
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "not an address");
    expect(localizeBannerUrl("https://shop.example.com/en/shop", "ar")).toBe("https://shop.example.com/en/shop");
  });
});

describe("banner links keep the shopper's language", () => {
  it("in the single top bar, including a link saved without a language", async () => {
    active.getActiveBanners.mockResolvedValue([banner(1, "/shop")]);
    render(await AnnouncementBar({ locale: "ar" }));
    expect(hrefs()).toEqual(["/ar/shop"]);
  });

  it("rotating top bar in Arabic slides towards the next one and loops without a gap", async () => {
    active.getActiveBanners.mockResolvedValue([banner(1, "/shop"), banner(2, "/shop")]);
    const { container } = render(await AnnouncementBar({ locale: "ar" }));
    const track = container.querySelector(".announcement-track")!;
    const slides = [...track.children];
    // The bar runs left to right even on a right-to-left page: on the clipping box, because that
    // decides which side a wider track starts from. Each text keeps its own direction.
    expect(track.parentElement!.getAttribute("dir")).toBe("ltr");
    expect(slides.map((slide) => [slide.getAttribute("dir"), slide.textContent])).toEqual([
      ["rtl", "عرض 1"],
      ["rtl", "عرض 2"],
      ["rtl", "عرض 1"],
    ]);
    expect(slides[2].getAttribute("aria-hidden")).toBe("true");
    expect(container.querySelector("style")!.textContent).toContain(`100% { transform: translateX(-${2 * (100 / 3)}%); }`);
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
