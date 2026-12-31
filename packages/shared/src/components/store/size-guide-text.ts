import type { Audience, EaseVerdict, Measure, PantLength } from "@/features/catalog/size-guide-types";

/** Arabic speaks to the shopper: the feminine form for women, the masculine otherwise. */
export const say = (audience: Audience | "unisex", her: string, him: string) => (audience === "women" ? her : him);

export const measureNames: Record<Measure | "sleeve", { ar: string; en: string }> = {
  shoulder: { ar: "الكتف", en: "Shoulder" },
  chest: { ar: "الصدر", en: "Chest" },
  waist: { ar: "الوسط", en: "Waist" },
  hips: { ar: "الأرداف", en: "Hips" },
  thigh: { ar: "الفخذ", en: "Thigh" },
  sleeve: { ar: "الكم", en: "Sleeve" },
};

export const verdictNames: Record<EaseVerdict, { ar: string; en: string; tone: string }> = {
  tight: { ar: "ضيق", en: "Tight", tone: "bg-rose-100 text-rose-900" },
  snug: { ar: "محكم", en: "Close", tone: "bg-amber-100 text-amber-900" },
  comfortable: { ar: "مريح", en: "Comfortable", tone: "bg-emerald-100 text-emerald-900" },
  roomy: { ar: "واسع", en: "Roomy", tone: "bg-sky-100 text-sky-900" },
};

export const pantNames: Record<PantLength, { ar: string; en: string }> = {
  short: { ar: "قصير", en: "Short" },
  regular: { ar: "عادي", en: "Regular" },
  long: { ar: "طويل", en: "Long" },
};

export const whatsappHref = (message: string) => `https://wa.me/201096733209?text=${encodeURIComponent(message)}`;
