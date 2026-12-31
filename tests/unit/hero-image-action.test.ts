import { beforeEach, describe, expect, it, vi } from "vitest";
import { saveHeroImageAction } from "../../apps/admin/src/features/cms/actions";
import { localizeBannerUrl } from "@/features/cms/types";
import { bannerInputSchema } from "@/features/cms/validation";

const repo = vi.hoisted(() => ({
  calls: [] as string[],
  getBannerById: vi.fn(),
  createBanner: vi.fn(),
  updateBanner: vi.fn(),
  uploadBannerImage: vi.fn(),
  deleteBannerImage: vi.fn(),
}));

vi.mock("@/server/auth/roles", () => ({ requireRoles: vi.fn(async () => ({ supabase: {} })) }));
vi.mock("@/lib/revalidate-storefront", () => ({ revalidatePath: vi.fn() }));
vi.mock("../../apps/admin/src/features/cms/admin-repository", () => repo);
vi.mock("@/features/cms/admin-repository", () => repo);

const photo = (type = "image/webp") => new File(["x"], "hero.webp", { type });
const form = (entries: Record<string, string | File>) => {
  const data = new FormData();
  for (const [key, value] of Object.entries(entries)) data.set(key, value);
  return data;
};

beforeEach(() => {
  vi.clearAllMocks();
  repo.calls.length = 0;
  repo.uploadBannerImage.mockResolvedValue("banners/new.webp");
  repo.getBannerById.mockResolvedValue({ id: 7, type: "hero", imagePath: "banners/old.webp" });
  repo.updateBanner.mockImplementation(async () => void repo.calls.push("update"));
  repo.deleteBannerImage.mockImplementation(async () => void repo.calls.push("delete"));
});

describe("home page photo", () => {
  it("creates a live, photo-only hero from a first upload", async () => {
    const result = await saveHeroImageAction(form({ image: photo(), titleEn: "", titleAr: "" }));

    expect(result.success).toBe(true);
    expect(repo.createBanner).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ type: "hero", image_path: "banners/new.webp", is_active: true, title_en: "" }),
    );
  });

  it("removes the old photo only after the new one is saved", async () => {
    await saveHeroImageAction(form({ bannerId: "7", image: photo() }));
    expect(repo.calls).toEqual(["update", "delete"]);
  });

  it("keeps the old photo when saving fails", async () => {
    repo.updateBanner.mockRejectedValue(new Error("database down"));
    const result = await saveHeroImageAction(form({ bannerId: "7", image: photo() }));

    expect(result.success).toBe(false);
    expect(repo.deleteBannerImage).not.toHaveBeenCalled();
  });

  it("refuses files that are not photos", async () => {
    const result = await saveHeroImageAction(form({ image: photo("text/html") }));

    expect(result.success).toBe(false);
    expect(repo.uploadBannerImage).not.toHaveBeenCalled();
  });
});

describe("banner rules", () => {
  it("lets the hero be a photo without a headline, but not other banners", () => {
    expect(bannerInputSchema.safeParse({ type: "hero", titleEn: "", titleAr: "" }).success).toBe(true);
    expect(bannerInputSchema.safeParse({ type: "promo", titleEn: "", titleAr: "" }).success).toBe(false);
  });

  it("keeps banner links in the shopper's language", () => {
    expect(localizeBannerUrl("/shop", "ar")).toBe("/ar/shop");
    expect(localizeBannerUrl("/en/shop?category=women", "ar")).toBe("/ar/shop?category=women");
    expect(localizeBannerUrl("/", "en")).toBe("/en");
    expect(localizeBannerUrl("https://example.com/a", "ar")).toBe("https://example.com/a");
  });
});
