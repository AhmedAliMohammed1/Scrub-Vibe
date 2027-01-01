"use client";

import { useState, useTransition } from "react";
import Image from "next/image";
import { ImageUp, Undo2 } from "lucide-react";
import type { Locale } from "@/lib/i18n";
import { removeCategoryPhotoAction, saveCategoryPhotoAction } from "@/features/cms/actions";
import { CATEGORY_SECTIONS, type CategorySection } from "@/features/cms/category-photos";
import { MAX_UPLOAD_BYTES, prepareImage } from "@/features/cms/prepare-image";
import { getBannerImageUrl } from "@/features/cms/types";

// The first box on the home page is wide and the others are tall; each preview has its box's shape.
const SECTIONS: Record<CategorySection, { ar: string; en: string; shape: string; sizeAr: string; sizeEn: string }> = {
  women: { ar: "سكراب حريمي", en: "Female scrubs", shape: "aspect-[4/3]", sizeAr: "صورة عريضة، ١٦٠٠×١٢٠٠", sizeEn: "Wide photo, 1600 × 1200" },
  men: { ar: "سكراب رجالي", en: "Male scrubs", shape: "aspect-[3/4]", sizeAr: "صورة طولية، ٩٠٠×١٢٠٠", sizeEn: "Tall photo, 900 × 1200" },
  unisex: { ar: "للجميع", en: "Unisex", shape: "aspect-[3/4]", sizeAr: "صورة طولية، ٩٠٠×١٢٠٠", sizeEn: "Tall photo, 900 × 1200" },
};

/** The photos of the "Shop by category" boxes. Choosing a photo publishes it. */
export function CategoryPhotosCard({ locale, photos }: { locale: Locale; photos: Partial<Record<CategorySection, string>> }) {
  const ar = locale === "ar";
  const [busy, setBusy] = useState<CategorySection | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  function run(section: CategorySection, work: () => Promise<{ success: boolean; error?: string }>, done: string) {
    setBusy(section);
    setMessage(null);
    startTransition(async () => {
      const result = await work().catch(() => ({ success: false, error: "save_failed" }));
      setMessage(
        result.success
          ? { ok: true, text: done }
          : {
              ok: false,
              text:
                result.error === "invalid_image"
                  ? ar ? "اختر صورة JPG أو PNG أو WebP أقل من ٤ ميجابايت." : "Choose a JPG, PNG or WebP photo under 4 MB."
                  : ar ? "تعذر الحفظ. حاول مرة أخرى." : "Could not save. Please try again.",
            },
      );
    });
  }

  async function upload(section: CategorySection, chosen: File | undefined) {
    if (!chosen) return;
    setMessage(null);
    const ready = await prepareImage(chosen);
    if (ready.size > MAX_UPLOAD_BYTES) {
      setMessage({ ok: false, text: ar ? "الصورة أكبر من ٤ ميجابايت." : "That photo is larger than 4 MB." });
      return;
    }
    const data = new FormData();
    data.set("section", section);
    data.set("image", ready);
    run(section, () => saveCategoryPhotoAction(data), ar ? "تم نشر الصورة على الصفحة الرئيسية." : "Photo published to your home page.");
  }

  function reset(section: CategorySection) {
    if (!window.confirm(ar ? "تمسح الصورة دي وترجع صورة المنتج؟" : "Delete this photo and go back to the product picture?")) return;
    run(section, () => removeCategoryPhotoAction(section), ar ? "رجعت صورة المنتج." : "Back to the product picture.");
  }

  return (
    <section aria-labelledby="category-photos-heading" className="rounded-3xl border border-[var(--border-subtle)] bg-white p-4 shadow-[var(--shadow-card)] md:p-6">
      <h2 id="category-photos-heading" className="font-serif text-xl">
        {ar ? "صور «تسوق حسب القسم»" : "“Shop by category” photos"}
      </h2>
      <p className="mt-1 text-sm text-[var(--text-muted)]">
        {ar
          ? "اختر صورة لكل مربع وهتتنشر على طول. من غير صورة، يظهر المربع بصورة أحد منتجات القسم. خلّي الوش في النص من فوق."
          : "Choose a photo for a box and it is published at once. A box without one shows a product picture from its section. Keep faces near the top, in the middle."}
      </p>

      <ul className="mt-4 grid items-start gap-4 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]">
        {CATEGORY_SECTIONS.map((section) => {
          const { shape, ...words } = SECTIONS[section];
          const name = ar ? words.ar : words.en;
          const url = getBannerImageUrl(photos[section] ?? null);
          const saving = pending && busy === section;
          return (
            <li key={section} className="min-w-0">
              <h3 className="text-sm font-bold">{name}</h3>
              <div className={`relative mt-1 overflow-hidden rounded-2xl bg-neutral-100 ${shape}`}>
                {url ? (
                  <Image src={url} alt={ar ? `صورة قسم ${name}` : `${name} photo`} fill sizes="(min-width: 640px) 340px, 100vw" className="object-cover object-top" />
                ) : (
                  <p className="absolute inset-0 grid place-items-center p-3 text-center text-sm text-[var(--text-muted)]">
                    {ar ? "الظاهر دلوقتي صورة منتج" : "Showing a product picture"}
                  </p>
                )}
              </div>
              <p className="mt-1 text-xs text-[var(--text-muted)]">{ar ? words.sizeAr : words.sizeEn}</p>
              <label className={`mt-2 flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-full bg-[var(--brand-950)] px-4 text-sm font-bold text-white hover:bg-[var(--brand-700)] focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[var(--brand-700)] ${pending ? "pointer-events-none opacity-50" : ""}`}>
                <ImageUp size={18} aria-hidden="true" />
                {saving ? (ar ? "جاري الحفظ…" : "Saving…") : url ? (ar ? "تغيير الصورة" : "Change photo") : ar ? "رفع صورة" : "Upload photo"}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/avif"
                  aria-label={ar ? `صورة قسم ${name}` : `Photo for ${name}`}
                  disabled={pending}
                  className="sr-only"
                  onChange={(event) => {
                    void upload(section, event.target.files?.[0]);
                    // Choosing the same file again must still count.
                    event.target.value = "";
                  }}
                />
              </label>
              {url && (
                <button type="button" onClick={() => reset(section)} disabled={pending} className="mt-1 flex min-h-11 w-full items-center justify-center gap-2 text-sm font-bold underline underline-offset-4 disabled:opacity-50">
                  <Undo2 size={16} className="rtl:-scale-x-100" aria-hidden="true" />
                  {ar ? "رجوع لصورة المنتج" : "Use product picture"}
                </button>
              )}
            </li>
          );
        })}
      </ul>
      <p role="status" className={`mt-2 min-h-5 text-sm font-semibold ${message?.ok ? "text-[var(--status-success)]" : "text-[var(--status-danger)]"}`}>
        {message?.text}
      </p>
    </section>
  );
}
