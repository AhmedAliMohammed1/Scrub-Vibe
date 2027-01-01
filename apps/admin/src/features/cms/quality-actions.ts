"use server";

import { revalidatePath } from "@/lib/revalidate-storefront";
import { requireRoles } from "@/server/auth/roles";
import { createBanner, deleteBannerImage, getBannerById, updateBanner, uploadBannerImage } from "@/features/cms/admin-repository";
import { isPicture } from "@/features/cms/file-kind";
import { QUALITY_DEFAULTS } from "@/features/cms/quality";

const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/avif"];

/** Publishes the words and photo of the quality and warranty block. It is the first promo banner. */
export async function saveQualityBlockAction(formData: FormData): Promise<{ success: boolean; error?: string }> {
  const { supabase } = await requireRoles(["admin", "super_admin"]);

  const field = (key: string, max: number) => String(formData.get(key) ?? "").replace(/\r\n/g, "\n").trim().slice(0, max);
  const words = {
    subtitle_en: field("subtitleEn", 200),
    subtitle_ar: field("subtitleAr", 200),
    title_en: field("titleEn", 200),
    title_ar: field("titleAr", 200),
    body_en: field("bodyEn", 1000),
    body_ar: field("bodyAr", 1000),
    cta_text_en: field("ctaTextEn", 100),
    cta_text_ar: field("ctaTextAr", 100),
  };
  if (!words.title_en || !words.title_ar) return { success: false, error: "title_required" };

  const file = formData.get("image");
  const image = file instanceof File && file.size > 0 ? file : null;
  if (image && (!IMAGE_TYPES.includes(image.type) || image.size > 5 * 1024 * 1024 || !(await isPicture(image)))) {
    return { success: false, error: "invalid_image" };
  }
  const bannerId = Number(formData.get("bannerId") ?? 0);

  try {
    const existing = Number.isInteger(bannerId) && bannerId > 0 ? await getBannerById(supabase, bannerId) : null;
    if (existing && existing.type !== "promo") return { success: false, error: "invalid_banner_id" };

    const changes = { ...words, is_active: true, starts_at: null, ends_at: null };
    const imagePath = image ? await uploadBannerImage(supabase, image, image.name) : null;

    if (existing) {
      await updateBanner(supabase, existing.id, imagePath ? { ...changes, image_path: imagePath } : changes);
      if (imagePath && existing.imagePath) await deleteBannerImage(supabase, existing.imagePath);
    } else {
      await createBanner(supabase, {
        ...changes,
        type: "promo",
        position: 0,
        image_path: imagePath,
        cta_url: QUALITY_DEFAULTS.ctaUrl,
        secondary_cta_text_en: QUALITY_DEFAULTS.secondaryCtaTextEn,
        secondary_cta_text_ar: QUALITY_DEFAULTS.secondaryCtaTextAr,
        secondary_cta_url: QUALITY_DEFAULTS.secondaryCtaUrl,
        bg_color: QUALITY_DEFAULTS.bgColor,
        text_color: QUALITY_DEFAULTS.textColor,
      });
    }

    revalidatePath("/[locale]", "page");
    revalidatePath("/[locale]/admin/banners", "page");
    return { success: true };
  } catch (error) {
    console.error("[cms/quality-actions] saveQualityBlockAction error:", error);
    return { success: false, error: "save_failed" };
  }
}
