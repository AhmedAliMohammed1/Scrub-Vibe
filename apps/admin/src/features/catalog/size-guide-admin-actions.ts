"use server";

import { revalidatePath } from "@/lib/revalidate-storefront";
import { redirect } from "next/navigation";
import type { Route } from "next";
import { z } from "zod";
import { requireRoles } from "@/server/auth/roles";
import type { Locale } from "@/lib/i18n";

// An empty box means "no measurement", not zero.
const measurement = (max: number) =>
  z.preprocess(
    (value) => (value === "" || value === undefined ? null : value),
    z.coerce.number().positive().max(max).nullable(),
  );

const sizeEntrySchema = z.object({
  id: z.string().optional(),
  productId: z.coerce.number().optional().nullable(),
  category: z.enum(["women", "men", "unisex"]),
  size: z.string().trim().min(1).max(10).toUpperCase(),
  sortOrder: z.coerce.number().int().min(1).max(20).default(1),
  chestCm: z.coerce.number().positive().max(300),
  shoulderCm: measurement(100),
  waistCm: measurement(300),
  hipCm: measurement(300),
  thighCm: measurement(150),
  sleeveCm: measurement(150),
  garmentLengthCm: measurement(200),
  pantsLengthCm: measurement(200),
  weightMinKg: measurement(300),
  weightMaxKg: measurement(300),
  noteEn: z.string().max(300).optional().nullable(),
  noteAr: z.string().max(300).optional().nullable(),
  locale: z.enum(["en", "ar"]).default("en"),
  redirectTab: z.string().optional(),
});

export async function upsertSizeChartEntryAction(formData: FormData) {
  const raw = Object.fromEntries(formData.entries());
  const parsed = sizeEntrySchema.safeParse(raw);
  const locale = (formData.get("locale") as Locale) === "ar" ? "ar" : "en";
  const redirectTab = (formData.get("redirectTab") as string) || "";

  if (!parsed.success) {
    const errorMsg =
      locale === "ar"
        ? "بيانات القياسات غير صالحة. يرجى التأكد من أن جميع الأرقام موجبة."
        : "Invalid measurements. Please ensure all values are positive numbers.";
    const tabQuery = redirectTab ? `&tab=${encodeURIComponent(redirectTab)}` : "";
    redirect(`/${locale}/admin/sizes?error=${encodeURIComponent(errorMsg)}${tabQuery}` as Route);
  }

  const { supabase } = await requireRoles(["admin", "super_admin"]);
  const data = parsed.data;

  if (data.weightMinKg && data.weightMaxKg && data.weightMinKg > data.weightMaxKg) {
    const errorMsg =
      locale === "ar"
        ? "أقل وزن لازم يكون أصغر من أكبر وزن."
        : "The lowest weight must not be above the highest.";
    const tabQuery = redirectTab ? `&tab=${encodeURIComponent(redirectTab)}` : "";
    redirect(`/${locale}/admin/sizes?error=${encodeURIComponent(errorMsg)}${tabQuery}` as Route);
  }

  const payload = {
    product_id: data.productId ? data.productId : null,
    category: data.category,
    size: data.size,
    sort_order: data.sortOrder,
    chest_cm: data.chestCm,
    shoulder_cm: data.shoulderCm,
    waist_cm: data.waistCm,
    hip_cm: data.hipCm,
    thigh_cm: data.thighCm,
    sleeve_cm: data.sleeveCm,
    garment_length_cm: data.garmentLengthCm,
    pants_length_cm: data.pantsLengthCm,
    weight_min_kg: data.weightMinKg,
    weight_max_kg: data.weightMaxKg,
    // Numbers the staff saved are confirmed, no longer calculated.
    is_estimated: false,
    weight_estimated: false,
    note_en: data.noteEn?.trim() || null,
    note_ar: data.noteAr?.trim() || null,
    updated_at: new Date().toISOString(),
  };

  // A product's own chart replaces the general one, so it starts as a full copy of it.
  if (data.productId) {
    const { count, error: countError } = await supabase
      .from("size_chart_entries")
      .select("id", { count: "exact", head: true })
      .eq("product_id", data.productId);
    if (!countError && count === 0) {
      const { data: general } = await supabase
        .from("size_chart_entries")
        .select("*")
        .is("product_id", null)
        .eq("category", data.category === "unisex" ? "women" : data.category)
        .not("chest_cm", "is", null);
      const copies = (general ?? []).map((row) => ({
        ...row,
        // New rows of their own, not the general ones under another name.
        id: crypto.randomUUID(),
        product_id: data.productId,
        category: data.category,
      }));
      if (copies.length) {
        const { error } = await supabase.from("size_chart_entries").insert(copies);
        if (error) console.error("[admin-sizes] Could not copy the general chart:", error);
      }
    }
  }

  let dbError: { message: string } | null = null;

  // The row to change is the one with this size in this chart.
  let query = supabase
    .from("size_chart_entries")
    .select("id")
    .eq("category", data.category)
    .eq("size", data.size);
  query = data.productId
    ? query.eq("product_id", data.productId)
    : query.is("product_id", null);
  const { data: existing } = await query.maybeSingle();

  const { error: saveError } = existing
    ? await supabase.from("size_chart_entries").update(payload).eq("id", existing.id)
    : await supabase.from("size_chart_entries").insert(payload);
  dbError = saveError;

  if (dbError) {
    console.error("[admin-sizes] Database error upserting size entry:", dbError);
    const errorMsg =
      locale === "ar"
        ? "تعذر حفظ المقاس في قاعدة البيانات."
        : "Failed to save measurement entry to the database.";
    const tabQuery = redirectTab ? `&tab=${encodeURIComponent(redirectTab)}` : "";
    redirect(`/${locale}/admin/sizes?error=${encodeURIComponent(errorMsg)}${tabQuery}` as Route);
  }

  revalidatePath(`/${locale}/admin/sizes`);
  revalidatePath(`/${locale}/products/[slug]`, "page");
  revalidatePath(`/${locale}/shop`, "page");

  const successMsg =
    locale === "ar"
      ? `تم حفظ قياسات المقاس ${data.size} بنجاح.`
      : `Measurements for size ${data.size} saved successfully.`;
  const tabQuery = redirectTab ? `&tab=${encodeURIComponent(redirectTab)}` : "";
  redirect(`/${locale}/admin/sizes?success=${encodeURIComponent(successMsg)}${tabQuery}` as Route);
}

export async function resetProductSizeChartToDefaultsAction(formData: FormData) {
  const productId = Number(formData.get("productId"));
  const locale = (formData.get("locale") as Locale) === "ar" ? "ar" : "en";
  const redirectTab = (formData.get("redirectTab") as string) || "products";

  if (!productId || productId <= 0) {
    const errorMsg =
      locale === "ar" ? "معرف المنتج غير صالح." : "Invalid product identifier.";
    redirect(`/${locale}/admin/sizes?error=${encodeURIComponent(errorMsg)}&tab=${encodeURIComponent(redirectTab)}` as Route);
  }

  const { supabase } = await requireRoles(["admin", "super_admin"]);

  const { error } = await supabase
    .from("size_chart_entries")
    .delete()
    .eq("product_id", productId);

  if (error) {
    console.error("[admin-sizes] Error resetting product size chart:", error);
    const errorMsg =
      locale === "ar"
        ? "تعذر إعادة تعيين مقاسات المنتج."
        : "Failed to reset product size chart.";
    redirect(`/${locale}/admin/sizes?error=${encodeURIComponent(errorMsg)}&tab=${encodeURIComponent(redirectTab)}` as Route);
  }

  revalidatePath(`/${locale}/admin/sizes`);
  revalidatePath(`/${locale}/products/[slug]`, "page");

  const successMsg =
    locale === "ar"
      ? "تمت استعادة المقاسات القياسية للمنتج بنجاح."
      : "Product sizing reset to standard collection defaults.";
  redirect(`/${locale}/admin/sizes?success=${encodeURIComponent(successMsg)}&tab=${encodeURIComponent(redirectTab)}` as Route);
}
