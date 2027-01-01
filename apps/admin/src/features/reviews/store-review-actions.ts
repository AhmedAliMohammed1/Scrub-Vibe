"use server";

import { z } from "zod";
import { revalidatePath } from "@/lib/revalidate-storefront";
import { requireRoles } from "@/server/auth/roles";
import { REVIEW_BUCKET, REVIEW_FILE_TYPES } from "@/features/review-wall/types";

const ROLES = ["content_editor", "product_manager", "admin", "super_admin"] as const;

const reviewSchema = z
  .object({
    name: z.string().trim().max(80),
    text: z.string().trim().max(1000),
    rating: z.number().int().min(1).max(5).nullable(),
    imagePath: z.string().regex(/^[0-9a-f-]{36}\.(jpg|png|webp|avif)$/).nullable(),
    videoPath: z.string().regex(/^[0-9a-f-]{36}\.(mp4|webm|mov)$/).nullable(),
  })
  .refine((review) => review.text || review.imagePath || review.videoPath);

function refresh() {
  revalidatePath("/[locale]", "page");
  revalidatePath("/[locale]/admin/reviews", "page");
}

/** A one-time address, so a video goes straight to storage and not through this server. */
export async function createReviewUploadAction(contentType: string) {
  const { supabase } = await requireRoles([...ROLES]);
  const extension = REVIEW_FILE_TYPES[contentType];
  if (!extension) return null;
  const { data, error } = await supabase.storage.from(REVIEW_BUCKET).createSignedUploadUrl(`${crypto.randomUUID()}.${extension}`);
  if (error) {
    console.error("[store-reviews] upload address error:", error.message);
    return null;
  }
  return { path: data.path, token: data.token };
}

export async function saveStoreReviewAction(input: z.input<typeof reviewSchema>): Promise<{ success: boolean }> {
  const { supabase } = await requireRoles([...ROLES]);
  const parsed = reviewSchema.safeParse(input);
  if (!parsed.success) return { success: false };
  const { name, text, rating, imagePath, videoPath } = parsed.data;
  const { error } = await supabase
    .from("store_reviews")
    .insert({ reviewer_name: name, body: text || null, rating, image_path: imagePath, video_path: videoPath });
  if (error) {
    console.error("[store-reviews] save error:", error.message);
    const files = [imagePath, videoPath].filter((path): path is string => Boolean(path));
    if (files.length) await supabase.storage.from(REVIEW_BUCKET).remove(files);
    return { success: false };
  }
  refresh();
  return { success: true };
}

export async function showStoreReviewAction(id: number, show: boolean): Promise<{ success: boolean }> {
  const { supabase } = await requireRoles([...ROLES]);
  const { error } = await supabase.from("store_reviews").update({ is_active: show }).eq("id", id);
  if (error) return { success: false };
  refresh();
  return { success: true };
}

export async function deleteStoreReviewAction(id: number): Promise<{ success: boolean }> {
  const { supabase } = await requireRoles([...ROLES]);
  const { data, error } = await supabase.from("store_reviews").delete().eq("id", id).select("image_path, video_path").single();
  if (error) return { success: false };
  const files = [data.image_path, data.video_path].filter((path): path is string => Boolean(path));
  if (files.length) await supabase.storage.from(REVIEW_BUCKET).remove(files);
  refresh();
  return { success: true };
}
