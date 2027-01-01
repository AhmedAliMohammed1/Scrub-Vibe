import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({ insert: vi.fn(), remove: vi.fn(), sign: vi.fn() }));
vi.mock("@/server/auth/roles", () => ({
  requireRoles: async () => ({
    supabase: { from: () => ({ insert: db.insert }), storage: { from: () => ({ remove: db.remove, createSignedUploadUrl: db.sign }) } },
  }),
}));
vi.mock("@/lib/revalidate-storefront", () => ({ revalidatePath: vi.fn() }));

import { createReviewUploadAction, saveStoreReviewAction } from "../../apps/admin/src/features/reviews/store-review-actions";

const empty = { name: "", text: "", rating: null, imagePath: null, videoPath: null };
const path = "11111111-1111-1111-1111-111111111111.mp4";

describe("reviews staff post", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    db.insert.mockResolvedValue({ error: null });
  });

  it("saves a video on its own", async () => {
    expect(await saveStoreReviewAction({ ...empty, videoPath: path })).toEqual({ success: true });
    expect(db.insert).toHaveBeenCalledWith({ reviewer_name: "", body: null, rating: null, image_path: null, video_path: path });
  });

  it("refuses an empty review or a path it did not make", async () => {
    expect(await saveStoreReviewAction(empty)).toEqual({ success: false });
    expect(await saveStoreReviewAction({ ...empty, videoPath: "../x.mp4" })).toEqual({ success: false });
    expect(db.insert).not.toHaveBeenCalled();
    expect(await createReviewUploadAction("text/html")).toBeNull();
    expect(db.sign).not.toHaveBeenCalled();
  });

  it("removes the uploaded file when saving fails", async () => {
    db.insert.mockResolvedValue({ error: { message: "no" } });
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await saveStoreReviewAction({ ...empty, videoPath: path })).toEqual({ success: false });
    expect(db.remove).toHaveBeenCalledWith([path]);
  });
});
