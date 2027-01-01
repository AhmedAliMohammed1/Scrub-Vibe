import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const repo = vi.hoisted(() => ({
  createBanner: vi.fn(),
  updateBanner: vi.fn(),
  getBannerById: vi.fn(),
  uploadBannerImage: vi.fn(),
  deleteBannerImage: vi.fn(),
}));
vi.mock("@/features/cms/admin-repository", () => repo);
vi.mock("@/server/auth/roles", () => ({ requireRoles: async () => ({ supabase: {} }) }));
vi.mock("@/lib/revalidate-storefront", () => ({ revalidatePath: vi.fn() }));

import { QualityCard } from "../../apps/admin/src/features/cms/quality-card";

describe("quality block editor", () => {
  beforeEach(() => vi.clearAllMocks());
  afterEach(cleanup);

  it("starts with the words now on the page and publishes what staff type", async () => {
    render(<QualityCard locale="en" banner={null} />);
    fireEvent.change(screen.getByLabelText("Headline in Arabic"), { target: { value: "كلامي أنا" } });
    fireEvent.click(screen.getByRole("button", { name: "Publish to home page" }));
    await waitFor(() => expect(repo.createBanner).toHaveBeenCalled());
    expect(repo.createBanner.mock.calls[0][1]).toMatchObject({ type: "promo", title_ar: "كلامي أنا", image_path: null, cta_url: "/shop" });
    expect(await screen.findByText("Published to your home page.")).toBeInTheDocument();
  });

  it("changes the existing banner without touching its photo or colours", async () => {
    repo.getBannerById.mockResolvedValue({ id: 7, type: "promo", imagePath: "a.webp" });
    const banner = { id: 7, titleAr: "قديم", titleEn: "Old", imagePath: null, updatedAt: "1" } as never;
    render(<QualityCard locale="en" banner={banner} />);
    fireEvent.click(screen.getByRole("button", { name: "Publish to home page" }));
    await waitFor(() => expect(repo.updateBanner).toHaveBeenCalled());
    const changes = repo.updateBanner.mock.calls[0][2];
    expect(changes).not.toHaveProperty("image_path");
    expect(changes).not.toHaveProperty("bg_color");
    expect(repo.createBanner).not.toHaveBeenCalled();
    expect(repo.deleteBannerImage).not.toHaveBeenCalled();
  });
});
