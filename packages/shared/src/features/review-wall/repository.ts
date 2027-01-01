import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { reviewMediaUrl, type WallReview } from "./types";

/**
 * Reviews for the home page: what staff posted, then approved customer reviews.
 * Each source stands alone, so one that cannot be read does not hide the other.
 */
export async function getWallReviews(supabase: SupabaseClient<Database>): Promise<WallReview[]> {
  const [posted, customers] = await Promise.all([
    supabase.from("store_reviews").select("*").eq("is_active", true).order("created_at", { ascending: false }).limit(30),
    supabase
      .from("product_reviews")
      .select("id, rating, title, body, reviewer_name")
      .eq("status", "approved")
      .order("is_featured", { ascending: false })
      .order("published_at", { ascending: false })
      .limit(20),
  ]);

  return [
    ...(posted.data ?? []).map((row) => ({
      key: `store-${row.id}`,
      name: row.reviewer_name,
      title: null,
      text: row.body,
      rating: row.rating,
      imageUrl: reviewMediaUrl(row.image_path),
      videoUrl: reviewMediaUrl(row.video_path),
      verified: false,
    })),
    ...(customers.data ?? []).map((row) => ({
      key: `customer-${row.id}`,
      name: row.reviewer_name,
      title: row.title,
      text: row.body,
      rating: row.rating,
      imageUrl: null,
      videoUrl: null,
      verified: true,
    })),
  ];
}
