import { getSupabaseEnvironment, hasSupabaseEnvironment } from "@/lib/supabase/config";

export const REVIEW_BUCKET = "review-media";
export const REVIEW_VIDEO_BYTES = 50 * 1024 * 1024;
export const REVIEW_IMAGE_BYTES = 5 * 1024 * 1024;

/** The file types the bucket takes, and the extension each is saved with. */
export const REVIEW_FILE_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/avif": "avif",
  "video/mp4": "mp4",
  "video/webm": "webm",
  "video/quicktime": "mov",
};

export type StoreReview = {
  id: number;
  reviewer_name: string;
  body: string | null;
  rating: number | null;
  image_path: string | null;
  video_path: string | null;
  is_active: boolean;
  created_at: string;
};

export type WallReview = {
  key: string;
  name: string;
  title: string | null;
  text: string | null;
  rating: number | null;
  imageUrl: string | null;
  videoUrl: string | null;
  verified: boolean;
};

export function reviewMediaUrl(path: string | null) {
  if (!path || !hasSupabaseEnvironment()) return null;
  return `${getSupabaseEnvironment().url}/storage/v1/object/public/${REVIEW_BUCKET}/${path}`;
}
