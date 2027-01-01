"use client";

import { useEffect, useState, useTransition } from "react";
import Image from "next/image";
import { ImageUp } from "lucide-react";
import type { Locale } from "@/lib/i18n";
import { MAX_UPLOAD_BYTES, prepareImage } from "@/features/cms/prepare-image";
import { QUALITY_DEFAULTS } from "@/features/cms/quality";
import { saveQualityBlockAction } from "@/features/cms/quality-actions";
import { getBannerImageUrl, type CmsBanner } from "@/features/cms/types";

const FIELDS = [
  { name: "subtitle", ar: "سطر صغير فوق العنوان", en: "Small line above the headline", max: 200, rows: 0 },
  { name: "title", ar: "العنوان", en: "Headline", max: 200, rows: 0 },
  { name: "body", ar: "الكلام", en: "Text", max: 1000, rows: 8 },
  { name: "ctaText", ar: "كلمة الزرار", en: "Button label", max: 100, rows: 0 },
] as const;

const LANGUAGES = [
  { suffix: "Ar", dir: "rtl", ar: "بالعربي", en: "in Arabic" },
  { suffix: "En", dir: "ltr", ar: "بالإنجليزي", en: "in English" },
] as const;

type Key = `${(typeof FIELDS)[number]["name"]}${"Ar" | "En"}`;

function wordsOf(banner: CmsBanner | null): Record<Key, string> {
  return Object.fromEntries(
    FIELDS.flatMap(({ name }) =>
      LANGUAGES.map(({ suffix }) => {
        const key: Key = `${name}${suffix}`;
        return [key, banner ? (banner[key] ?? "") : QUALITY_DEFAULTS[key]];
      }),
    ),
  ) as Record<Key, string>;
}

/** Staff write the quality and warranty block of the home page here. */
export function QualityCard({ locale, banner }: { locale: Locale; banner: CmsBanner | null }) {
  const ar = locale === "ar";
  const [words, setWords] = useState(() => wordsOf(banner));
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  // Follow the banner when it is changed in the list below.
  const version = `${banner?.id}|${banner?.updatedAt}`;
  const [seen, setSeen] = useState(version);
  if (seen !== version) {
    setSeen(version);
    setWords(wordsOf(banner));
    setFile(null);
    setPreview(null);
  }

  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL?.(preview);
    },
    [preview],
  );

  async function choose(chosen: File | undefined) {
    if (!chosen) return;
    setMessage(null);
    const ready = await prepareImage(chosen);
    if (!ready.type.startsWith("image/") || ready.size > MAX_UPLOAD_BYTES) {
      setMessage({ ok: false, text: ar ? "اختر صورة أقل من ٤ ميجابايت." : "Choose a photo under 4 MB." });
      return;
    }
    setFile(ready);
    setPreview(URL.createObjectURL(ready));
  }

  function publish(event: React.FormEvent) {
    event.preventDefault();
    setMessage(null);
    const data = new FormData();
    if (banner) data.set("bannerId", String(banner.id));
    if (file) data.set("image", file);
    for (const [key, value] of Object.entries(words)) data.set(key, value);
    startTransition(async () => {
      const result = await saveQualityBlockAction(data).catch(() => ({ success: false, error: "save_failed" }));
      if (result.success) setFile(null);
      setMessage(
        result.success
          ? { ok: true, text: ar ? "تم النشر على الصفحة الرئيسية." : "Published to your home page." }
          : {
              ok: false,
              text:
                result.error === "title_required"
                  ? ar ? "اكتب العنوان بالعربي وبالإنجليزي." : "Write the headline in Arabic and in English."
                  : result.error === "invalid_image"
                    ? ar ? "الملف ده مش صورة. اختار صورة JPG أو PNG أو WebP." : "That file is not a photo. Choose a JPG, PNG or WebP."
                    : ar ? "تعذر الحفظ. حاول مرة أخرى." : "Could not save. Please try again.",
            },
      );
    });
  }

  const shown = preview ?? getBannerImageUrl(banner?.imagePath ?? null);
  const input = "mt-1 w-full rounded-xl border border-[var(--border-control)] bg-white px-3 text-sm";

  return (
    <section aria-labelledby="quality-block-heading" className="rounded-3xl border border-[var(--border-subtle)] bg-white p-4 shadow-[var(--shadow-card)] md:p-6">
      <h2 id="quality-block-heading" className="font-serif text-xl">
        {ar ? "قسم الجودة والضمان" : "Quality and warranty block"}
      </h2>
      <p className="mt-1 text-sm text-[var(--text-muted)]">
        {ar
          ? "اكتب اللي انت عايزه تحت المنتجات في الصفحة الرئيسية. أي سطر يبدأ بشرطة (-) هيظهر كنقطة بعلامة صح."
          : "Write what you like under the products on the home page. A line starting with a dash (-) shows as a ticked point."}
      </p>

      <form onSubmit={publish} className="mt-4 grid gap-4">
        <div className="grid items-start gap-4 md:grid-cols-2">
          {LANGUAGES.map((language) => (
            <div key={language.suffix} className="grid min-w-0 gap-3">
              {FIELDS.map((field) => {
                const key: Key = `${field.name}${language.suffix}`;
                const shared = {
                  name: key,
                  dir: language.dir,
                  value: words[key],
                  maxLength: field.max,
                  required: field.name === "title",
                  autoComplete: "off",
                  onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
                    setWords((current) => ({ ...current, [key]: event.target.value })),
                };
                return (
                  <label key={key} className="text-sm font-semibold">
                    {ar ? `${field.ar} ${language.ar}` : `${field.en} ${language.en}`}
                    {field.rows ? (
                      <textarea {...shared} rows={field.rows} className={`${input} py-2 leading-relaxed`} />
                    ) : (
                      <input {...shared} className={`${input} min-h-11`} />
                    )}
                  </label>
                );
              })}
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-4">
          {shown ? (
            <div className="relative aspect-[4/5] w-28 overflow-hidden rounded-2xl bg-neutral-100">
              <Image src={shown} alt={ar ? "صورة القسم" : "Block photo"} fill sizes="112px" className="object-cover" />
            </div>
          ) : (
            <p className="text-sm text-[var(--text-muted)]">{ar ? "الظاهر دلوقتي صورة الخامة الأساسية." : "Showing the standard fabric close-up."}</p>
          )}
          <label className="flex min-h-11 cursor-pointer items-center gap-2 rounded-full border border-[var(--border-control)] px-5 text-sm font-bold focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[var(--brand-700)]">
            <ImageUp size={18} aria-hidden="true" />
            {shown ? (ar ? "تغيير الصورة" : "Change photo") : ar ? "رفع صورة" : "Upload photo"}
            <input
              type="file"
              accept={"image/jpeg,image/png,image/webp,image/avif"}
              aria-label={ar ? "صورة قسم الجودة" : "Quality block photo"}
              className="sr-only"
              onChange={(event) => {
                void choose(event.target.files?.[0]);
                event.target.value = "";
              }}
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" disabled={pending} className="min-h-11 rounded-full bg-[var(--brand-950)] px-6 text-sm font-bold text-white hover:bg-[var(--brand-700)] disabled:opacity-50">
            {pending ? (ar ? "جاري الحفظ…" : "Saving…") : ar ? "نشر على الصفحة الرئيسية" : "Publish to home page"}
          </button>
          <p role="status" className={`text-sm font-semibold ${message?.ok ? "text-[var(--status-success)]" : "text-[var(--status-danger)]"}`}>
            {message?.text}
          </p>
        </div>
      </form>
    </section>
  );
}
