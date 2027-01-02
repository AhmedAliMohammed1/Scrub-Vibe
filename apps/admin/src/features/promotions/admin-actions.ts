"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "@/lib/revalidate-storefront";
import type { Locale } from "@/lib/i18n";
import { requireRoles } from "@/server/auth/roles";
import { campaignFormSchema, discountCodeFormSchema, payFullFormSchema } from "@/features/promotions/validation";

export type PromotionActionState = {
  status: "idle" | "success" | "error";
  message: string;
};

function message(locale: Locale, en: string, ar: string) {
  return locale === "ar" ? ar : en;
}

function nullableMoney(value: number | "") {
  return value === "" ? null : Math.round(value * 100);
}

function refreshPromotionPages() {
  revalidatePath("/en/admin/discounts");
  revalidatePath("/ar/admin/discounts");
  revalidatePath("/en/checkout");
  revalidatePath("/ar/checkout");
}

export async function saveCampaignAction(
  _previous: PromotionActionState,
  formData: FormData,
): Promise<PromotionActionState> {
  const locale: Locale = formData.get("locale") === "ar" ? "ar" : "en";
  const parsed = campaignFormSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return {
      status: "error",
      message: message(
        locale,
        "Check the campaign names, dates, budget and UTM value.",
        "راجع أسماء الحملة والتواريخ والميزانية وقيمة UTM.",
      ),
    };
  }

  const { supabase, userId } = await requireRoles(["admin", "super_admin"]);
  const value = parsed.data;
  const record = {
    name_en: value.nameEn,
    name_ar: value.nameAr,
    description_en: value.descriptionEn || null,
    description_ar: value.descriptionAr || null,
    channel: value.channel,
    utm_campaign: value.utmCampaign || null,
    budget_minor: nullableMoney(value.budget),
    starts_on: value.startsOn,
    ends_on: value.endsOn,
    is_active: formData.get("isActive") === "on",
    updated_at: new Date().toISOString(),
  };
  const result = value.campaignId
    ? await supabase
        .from("discount_campaigns")
        .update(record)
        .eq("id", value.campaignId)
    : await supabase
        .from("discount_campaigns")
        .insert({ ...record, created_by: userId });

  if (result.error) {
    return {
      status: "error",
      message: message(
        locale,
        "The campaign could not be saved.",
        "تعذر حفظ الحملة.",
      ),
    };
  }
  refreshPromotionPages();
  return {
    status: "success",
    message: message(locale, "Campaign saved.", "تم حفظ الحملة."),
  };
}

export async function saveDiscountCodeAction(
  _previous: PromotionActionState,
  formData: FormData,
): Promise<PromotionActionState> {
  const locale: Locale = formData.get("locale") === "ar" ? "ar" : "en";
  const parsed = discountCodeFormSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return {
      status: "error",
      message: message(
        locale,
        "Check the code, value, dates and usage limits.",
        "راجع الكود والقيمة والتواريخ وحدود الاستخدام.",
      ),
    };
  }

  const { supabase, userId } = await requireRoles(["admin", "super_admin"]);
  const value = parsed.data;
  const record = {
    campaign_id: value.campaignId === "" ? null : value.campaignId,
    code: value.code,
    discount_type: value.discountType,
    value:
      value.discountType === "percentage"
        ? Math.round(value.value * 100)
        : Math.round(value.value * 100),
    minimum_subtotal_minor: Math.round(value.minimumSubtotal * 100),
    maximum_discount_minor:
      value.discountType === "percentage"
        ? nullableMoney(value.maximumDiscount)
        : null,
    usage_limit: value.usageLimit === "" ? null : value.usageLimit,
    per_customer_limit: value.perCustomerLimit,
    starts_on: value.startsOn || null,
    ends_on: value.endsOn || null,
    is_active: formData.get("isActive") === "on",
    updated_at: new Date().toISOString(),
  };
  const result = value.discountCodeId
    ? await supabase
        .from("discount_codes")
        .update(record)
        .eq("id", value.discountCodeId)
    : await supabase
        .from("discount_codes")
        .insert({ ...record, created_by: userId });

  if (result.error) {
    const duplicate = result.error.code === "23505";
    return {
      status: "error",
      message: duplicate
        ? message(
            locale,
            "That discount code already exists.",
            "كود الخصم مستخدم بالفعل.",
          )
        : message(
            locale,
            "The discount code could not be saved.",
            "تعذر حفظ كود الخصم.",
          ),
    };
  }
  refreshPromotionPages();
  return {
    status: "success",
    message: message(locale, "Discount code saved.", "تم حفظ كود الخصم."),
  };
}

/** Removes a code for good. Orders that used it keep their amounts. */
export async function deleteDiscountCodeAction(formData: FormData) {
  const locale: Locale = formData.get("locale") === "ar" ? "ar" : "en";
  const id = Number(formData.get("discountCodeId"));
  const { supabase } = await requireRoles(["admin", "super_admin"]);
  const { data } = Number.isSafeInteger(id) && id > 0
    ? await supabase.from("discount_codes").delete().eq("id", id).select("code").maybeSingle()
    : { data: null };
  refreshPromotionPages();
  redirect(`/${locale}/admin/discounts?${data ? `deleted=${encodeURIComponent(data.code)}` : "failed=delete"}`);
}

export async function savePayFullDiscountAction(
  _previous: PromotionActionState,
  formData: FormData,
): Promise<PromotionActionState> {
  const locale: Locale = formData.get("locale") === "ar" ? "ar" : "en";
  const parsed = payFullFormSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return {
      status: "error",
      message: parsed.error.flatten().fieldErrors.endsAt
        ? message(locale, "The end must be after the start.", "معاد الانتهاء لازم يكون بعد معاد البداية.")
        : message(locale, "The discount must be between 0.5% and 50%.", "نسبة الخصم لازم تكون من 0.5% لحد 50%."),
    };
  }

  const { supabase } = await requireRoles(["admin", "super_admin"]);
  const enabled = formData.get("isActive") === "on";
  const value = parsed.data;
  const { error } = await supabase.rpc("save_pay_full_discount", {
    p_enabled: enabled,
    p_percent_bp: Math.round(value.percent * 100),
    p_starts_local: value.startsAt || undefined,
    p_ends_local: value.endsAt || undefined,
  });
  if (error) {
    return {
      status: "error",
      message: message(locale, "The discount could not be saved.", "تعذر حفظ الخصم."),
    };
  }
  refreshPromotionPages();
  return {
    status: "success",
    message: enabled
      ? message(locale, "Saved. It shows at checkout during these times.", "اتحفظ. هيظهر في صفحة الدفع في المواعيد دي.")
      : message(locale, "Saved. The discount is off.", "اتحفظ. الخصم متوقف."),
  };
}
