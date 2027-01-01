// @vitest-environment node
// The upload is read on the server, and the browser stand-in cannot read file bytes.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { categoryPhotos } from "@/features/cms/category-photos";
import { isPicture, isVideo } from "@/features/cms/file-kind";
import { publicFetchOptions } from "@/lib/supabase/public-fetch";

const storage = vi.hoisted(() => ({
  list: vi.fn(),
  upload: vi.fn(),
  copy: vi.fn(),
  remove: vi.fn(),
  roles: vi.fn(),
}));

vi.mock("@/server/auth/roles", () => ({
  requireRoles: async (roles: string[]) => {
    storage.roles(roles);
    return { supabase: { storage: { from: () => ({ list: storage.list, upload: storage.upload, copy: storage.copy, remove: storage.remove }) } } };
  },
}));
vi.mock("@/lib/revalidate-storefront", () => ({ revalidatePath: vi.fn() }));

import { positionCategoryPhotoAction, removeCategoryPhotoAction, saveCategoryPhotoAction } from "../../apps/admin/src/features/cms/actions";

const WEBP = "RIFF0000WEBPVP8 ";
const photo = (type = "image/webp", section = "men", content: string | Uint8Array<ArrayBuffer> = WEBP) => {
  const data = new FormData();
  data.set("section", section);
  data.set("image", new File([content], "a.webp", { type }));
  return data;
};

describe("shop by category photos", () => {
  beforeEach(() => {
    storage.list.mockReset().mockResolvedValue({ data: [{ name: "men-100.jpg" }, { name: "women-100.webp" }], error: null });
    storage.upload.mockReset().mockResolvedValue({ error: null });
    storage.copy.mockReset().mockResolvedValue({ error: null });
    storage.remove.mockReset().mockResolvedValue({ error: null });
    storage.roles.mockReset();
  });

  it("takes the newest photo of each section and ignores other files", () => {
    expect(categoryPhotos(["men-100.jpg", "men-200.webp", "women-5.png", "unisex.txt", "other-1.jpg", ".emptyFolderPlaceholder"]))
      .toEqual({ men: { path: "categories/men-200.webp", x: 50, y: 0 }, women: { path: "categories/women-5.png", x: 50, y: 0 } });
  });

  it("reads the position kept in the file's name", () => {
    expect(categoryPhotos(["men-100.jpg", "men-200-30x75.jpg", "women-300-999x0.webp"])).toEqual({
      men: { path: "categories/men-200-30x75.jpg", x: 30, y: 75 },
      women: { path: "categories/women-300-999x0.webp", x: 100, y: 0 },
    });
  });

  it("saves a new position as a copy under a new name, keeping the one shown until then", async () => {
    storage.list.mockResolvedValue({ data: [{ name: "men-100.jpg" }, { name: "men-200-10x10.jpg" }], error: null });
    expect(await positionCategoryPhotoAction("men", 40, 100)).toEqual({ success: true });
    expect(storage.roles).toHaveBeenCalledWith(["admin", "super_admin"]);
    expect(storage.copy.mock.calls[0][0]).toBe("categories/men-200-10x10.jpg");
    expect(storage.copy.mock.calls[0][1]).toMatch(/^categories\/men-\d+-40x100\.jpg$/);
    expect(storage.remove).toHaveBeenCalledWith(["categories/men-100.jpg"]);
  });

  it("refuses a position outside the photo, and a section without one", async () => {
    for (const [x, y] of [[-1, 0], [0, 101], [1.5, 0], [Number.NaN, 0]])
      expect((await positionCategoryPhotoAction("men", x, y)).error).toBe("invalid_position");
    expect((await positionCategoryPhotoAction("unisex", 50, 50)).error).toBe("no_photo");
    expect(storage.copy).not.toHaveBeenCalled();
  });

  it("uploads the new photo, then removes that section's older ones but the one just replaced", async () => {
    storage.list.mockResolvedValue({ data: [{ name: "men-100.jpg" }, { name: "men-200.jpg" }, { name: "women-100.webp" }], error: null });
    expect(await saveCategoryPhotoAction(photo("image/jpeg"))).toEqual({ success: true });
    expect(storage.roles).toHaveBeenCalledWith(["admin", "super_admin"]);
    expect(storage.upload.mock.calls[0][0]).toMatch(/^categories\/men-\d+\.jpg$/);
    expect(storage.remove).toHaveBeenCalledWith(["categories/men-100.jpg"]);
  });

  it("keeps the old photo when the upload fails", async () => {
    storage.upload.mockResolvedValue({ error: { message: "full" } });
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await saveCategoryPhotoAction(photo())).toEqual({ success: false, error: "save_failed" });
    expect(storage.remove).not.toHaveBeenCalled();
  });

  it("refuses an unknown section or a file that is not a plain picture", async () => {
    expect((await saveCategoryPhotoAction(photo("image/webp", "kids"))).error).toBe("invalid_section");
    expect((await saveCategoryPhotoAction(photo("image/svg+xml"))).error).toBe("invalid_image");
    expect((await removeCategoryPhotoAction("../men")).error).toBe("invalid_section");
    expect(storage.upload).not.toHaveBeenCalled();
    expect(storage.remove).not.toHaveBeenCalled();
  });

  it("reads the file itself, so a renamed text or SVG file does not replace a photo", async () => {
    for (const content of ["just some words, not a photo", "<svg xmlns='http://www.w3.org/2000/svg'/>", ""])
      expect((await saveCategoryPhotoAction(photo("image/jpeg", "men", content))).error).toBe("invalid_image");
    expect(storage.upload).not.toHaveBeenCalled();
    expect(storage.remove).not.toHaveBeenCalled();
  });

  it("accepts JPEG, PNG, WebP and AVIF content", async () => {
    const heads = [[0xff, 0xd8, 0xff, 0xe0], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]].map((bytes) => new Uint8Array(bytes));
    for (const content of [...heads, WEBP, "\0\0\0 ftypavif\0\0\0\0"])
      expect(await isPicture(new Blob([content]))).toBe(true);
  });

  it("tells a video from a renamed text file", async () => {
    for (const content of [new Uint8Array([0x1a, 0x45, 0xdf, 0xa3]), "\0\0\0 ftypisom", "\0\0\0\bwide"])
      expect(await isVideo(new Blob([content]))).toBe(true);
    for (const content of ["just some words, not a video", ""]) expect(await isVideo(new Blob([content]))).toBe(false);
  });

  it("goes back to the product picture by removing the section's photos", async () => {
    expect(await removeCategoryPhotoAction("women")).toEqual({ success: true });
    expect(storage.remove).toHaveBeenCalledWith(["categories/women-100.webp"]);
  });

  it("caches the shop's read of the folder, and no other storage request", () => {
    const post = { method: "POST" };
    expect(publicFetchOptions("https://p.supabase.co/storage/v1/object/list/banners", post)).toMatchObject({ cache: "force-cache" });
    for (const path of ["object/list/payment-proofs", "object/banners/x.jpg", "object/sign/banners/x.jpg"])
      expect(publicFetchOptions(`https://p.supabase.co/storage/v1/${path}`, post)).toEqual({ cache: "no-store" });
  });
});
