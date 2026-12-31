import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { deleteBannerAction, saveHeroImageAction, updateBannerAction } from "../../apps/admin/src/features/cms/actions";
import { BannerForm } from "../../apps/admin/src/features/cms/banner-form";
import { HeroImageCard } from "../../apps/admin/src/features/cms/hero-image-card";
import { HeroCarousel } from "@/features/cms/hero-carousel";
import { mapBannerRow } from "@/features/cms/types";

const repo = vi.hoisted(() => ({
  getBannerById: vi.fn(),
  createBanner: vi.fn(),
  updateBanner: vi.fn(),
  deleteBanner: vi.fn(),
  uploadBannerImage: vi.fn(),
  deleteBannerImage: vi.fn(),
  toggleBannerActive: vi.fn(),
  reorderBanners: vi.fn(),
}));

vi.mock("@/server/auth/roles", () => ({ requireRoles: vi.fn(async () => ({ supabase: {} })) }));
vi.mock("@/lib/revalidate-storefront", () => ({ revalidatePath: vi.fn() }));
vi.mock("../../apps/admin/src/features/cms/admin-repository", () => repo);
vi.mock("@/features/cms/admin-repository", () => repo);

const banner = (changes: Record<string, unknown> = {}) =>
  mapBannerRow({ id: 7, type: "hero", title_en: "Headline", title_ar: "عنوان", image_path: "banners/wide.webp", ...changes });
const photo = () => new File(["x"], "tall.webp", { type: "image/webp" });
const form = (entries: Record<string, string | File>) => {
  const data = new FormData();
  for (const [key, value] of Object.entries({ type: "hero", titleEn: "a", titleAr: "b", ...entries })) data.set(key, value);
  return data;
};
const saved = () => repo.updateBanner.mock.calls[0]![2] as Record<string, unknown>;

beforeAll(() => {
  URL.createObjectURL = () => "blob:preview";
  window.matchMedia = vi.fn().mockReturnValue({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() });
});
beforeEach(() => {
  vi.clearAllMocks();
  repo.getBannerById.mockResolvedValue(banner({ mobile_image_path: "banners/old-phone.webp" }));
  repo.uploadBannerImage.mockResolvedValue("banners/new-phone.webp");
});
afterEach(cleanup);

describe("saving a phone photo", () => {
  it("stores it and then removes the one it replaces", async () => {
    await updateBannerAction(7, form({ mobileImage: photo() }));

    expect(saved()).toMatchObject({ mobile_image_path: "banners/new-phone.webp", image_path: "banners/wide.webp" });
    expect(repo.deleteBannerImage).toHaveBeenCalledExactlyOnceWith(expect.anything(), "banners/old-phone.webp");
  });

  it("leaves the column alone when nothing changes, so it works without the column", async () => {
    repo.getBannerById.mockResolvedValue(banner());
    await updateBannerAction(7, form({}));
    await saveHeroImageAction(form({ bannerId: "7" }));

    for (const call of repo.updateBanner.mock.calls) expect(call[2]).not.toHaveProperty("mobile_image_path");
    expect(repo.deleteBannerImage).not.toHaveBeenCalled();
  });

  it("goes back to the crop when the phone photo is removed", async () => {
    await saveHeroImageAction(form({ bannerId: "7", removeMobileImage: "true" }));

    expect(saved()).toMatchObject({ mobile_image_path: null, image_path: "banners/wide.webp" });
    expect(repo.deleteBannerImage).toHaveBeenCalledExactlyOnceWith(expect.anything(), "banners/old-phone.webp");
  });

  it("deletes both photos with the banner", async () => {
    await deleteBannerAction(7);
    expect(repo.deleteBannerImage.mock.calls.map((call) => call[1])).toEqual(["banners/wide.webp", "banners/old-phone.webp"]);
  });
});

describe("saving the pop-up switch", () => {
  const announcement = (changes: Record<string, unknown> = {}) => banner({ type: "announcement", image_path: null, ...changes });

  it("is written when it changes, both on and off", async () => {
    repo.getBannerById.mockResolvedValue(announcement());
    await updateBannerAction(7, form({ type: "announcement", showPopup: "on" }));
    expect(saved()).toMatchObject({ show_popup: true });

    repo.updateBanner.mockClear();
    repo.getBannerById.mockResolvedValue(announcement({ show_popup: true }));
    await updateBannerAction(7, form({ type: "announcement" }));
    expect(saved()).toMatchObject({ show_popup: false });
  });

  it("leaves the column alone on banners that never had it", async () => {
    repo.getBannerById.mockResolvedValue(banner());
    await updateBannerAction(7, form({}));
    expect(saved()).not.toHaveProperty("show_popup");
  });

  it("is offered for announcements only", () => {
    const { container, unmount } = render(<BannerForm locale="en" banner={announcement({ show_popup: true })} onClose={() => undefined} onSuccess={() => undefined} />);
    expect(container.querySelector<HTMLInputElement>('input[name="showPopup"]')!.checked).toBe(true);
    unmount();

    render(<BannerForm locale="en" banner={banner()} onClose={() => undefined} onSuccess={() => undefined} />);
    expect(screen.queryByText("Also show as a pop-up")).toBeNull();
  });
});

describe("choosing a phone photo", () => {
  it("offers a second upload in the banner form and marks a removal", () => {
    const { container } = render(<BannerForm locale="en" banner={banner({ mobile_image_path: "banners/p.webp" })} onClose={() => undefined} onSuccess={() => undefined} />);
    expect(container.querySelector('input[type="file"][name="mobileImage"]')).not.toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Remove Phone image (optional)" }));
    expect(container.querySelector('input[name="removeMobileImage"]')).not.toBeNull();
    expect(container.querySelector('input[name="removeImage"]')).toBeNull();
  });

  it("can be removed again on the home page card", () => {
    render(<HeroImageCard locale="en" banner={banner({ mobile_image_path: "banners/p.webp" })} />);
    expect(screen.getByText("On a phone: your phone photo")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Remove phone photo" }));
    expect(screen.getByText("On a phone: cut from the computer photo")).toBeTruthy();
  });
});

describe("shop", () => {
  it("serves the phone photo to narrow screens only", () => {
    const { container } = render(<HeroCarousel locale="en" banners={[banner({ mobile_image_path: "banners/p.webp" })]} />);
    const source = container.querySelector("picture source")!;

    expect(source.getAttribute("media")).toBe("(max-width: 767px)");
    expect(source.getAttribute("srcset")).toContain("p.webp");
    expect(container.querySelector("picture img")!.getAttribute("srcset")).toContain("wide.webp");
  });

  it("keeps the single cropped photo when there is no phone photo", () => {
    const { container } = render(<HeroCarousel locale="en" banners={[banner()]} />);
    expect(container.querySelector("picture")).toBeNull();
    expect(container.querySelector("img")).not.toBeNull();
  });
});
