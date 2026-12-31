"use client";

import { useEffect, useState, useTransition } from "react";
import Image from "next/image";
import { ImageUp } from "lucide-react";
import type { Locale } from "@/lib/i18n";
import { saveHeroImageAction, toggleBannerAction } from "@/features/cms/actions";
import { MAX_UPLOAD_BYTES, prepareImage } from "@/features/cms/prepare-image";
import { getBannerImageUrl, getBannerStatus, type CmsBanner } from "@/features/cms/types";

function PhotoDrop({ label, action, hint, onFile }: { label: string; action: string; hint: string; onFile: (file: File | undefined) => void }) {
  const [dragging, setDragging] = useState(false);
  return (
    <label
      onDragOver={(event) => {
        event.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(event) => {
        event.preventDefault();
        setDragging(false);
        onFile(event.dataTransfer.files[0]);
      }}
      className={`flex min-h-32 cursor-pointer flex-col items-center justify-center gap-1 rounded-2xl border-2 border-dashed p-4 text-center focus-within:outline-2 focus-within:outline-[var(--brand-700)] ${dragging ? "border-[var(--brand-700)] bg-[var(--brand-surface)]" : "border-[var(--border-control)]"}`}
    >
      <span className="text-xs font-bold text-[var(--text-muted)]">{label}</span>
      <ImageUp size={24} className="text-[var(--brand-700)]" aria-hidden="true" />
      <span className="text-sm font-bold">{action}</span>
      <span className="text-xs text-[var(--text-muted)]">{hint}</span>
      <input
        type="file"
        accept="image/jpeg,image/png,image/webp,image/avif"
        aria-label={label}
        className="sr-only"
        onChange={(event) => {
          onFile(event.target.files?.[0]);
          // Choosing the same file again, after removing it, must still count.
          event.target.value = "";
        }}
      />
    </label>
  );
}

/** The one-step way to put a photo at the top of the home page. */
export function HeroImageCard({ locale, banner }: { locale: Locale; banner: CmsBanner | null }) {
  const ar = locale === "ar";
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [titleEn, setTitleEn] = useState(banner ? banner.titleEn : "Confidence for every shift.");
  const [titleAr, setTitleAr] = useState(banner ? banner.titleAr : "ثقة في كل شيفت.");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [phoneFile, setPhoneFile] = useState<File | null>(null);
  const [phonePreview, setPhonePreview] = useState<string | null>(null);
  const [removePhone, setRemovePhone] = useState(false);
  const [pending, startTransition] = useTransition();

  // Follow the banner when it is changed below, or when a different one takes its place.
  const picture = `${banner?.id}|${banner?.imagePath}|${banner?.mobileImagePath}`;
  const headlines = `${banner?.id}|${banner?.titleEn}|${banner?.titleAr}`;
  const [seenPicture, setSeenPicture] = useState(picture);
  const [seenHeadlines, setSeenHeadlines] = useState(headlines);
  if (seenPicture !== picture) {
    setSeenPicture(picture);
    setFile(null);
    setPreview(null);
    setPhoneFile(null);
    setPhonePreview(null);
    setRemovePhone(false);
  }
  if (seenHeadlines !== headlines) {
    setSeenHeadlines(headlines);
    if (banner) {
      setTitleEn(banner.titleEn);
      setTitleAr(banner.titleAr);
    }
  }

  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL?.(preview);
    },
    [preview],
  );
  useEffect(
    () => () => {
      if (phonePreview) URL.revokeObjectURL?.(phonePreview);
    },
    [phonePreview],
  );

  const shown = preview ?? getBannerImageUrl(banner?.imagePath ?? null);
  const phoneShown = removePhone ? null : phonePreview ?? getBannerImageUrl(banner?.mobileImagePath ?? null);
  const live = Boolean(banner?.imagePath) && getBannerStatus(banner!) === "live";

  async function choose(chosen: File | undefined, forPhone = false) {
    if (!chosen) return;
    setMessage(null);
    if (!chosen.type.startsWith("image/")) {
      setMessage({ ok: false, text: ar ? "اختر ملف صورة." : "Choose an image file." });
      return;
    }
    const ready = await prepareImage(chosen);
    if (ready.size > 5 * 1024 * 1024) {
      setMessage({ ok: false, text: ar ? "الصورة أكبر من ٥ ميجابايت." : "That photo is larger than 5 MB." });
      return;
    }
    if (forPhone) {
      setRemovePhone(false);
      setPhoneFile(ready);
      setPhonePreview(URL.createObjectURL(ready));
    } else {
      setFile(ready);
      setPreview(URL.createObjectURL(ready));
    }
  }

  function removePhonePhoto() {
    setMessage(null);
    setPhoneFile(null);
    setPhonePreview(null);
    // Nothing to delete on the server when the photo was only just chosen.
    setRemovePhone(Boolean(banner?.mobileImagePath));
  }

  function publish(event: React.FormEvent) {
    event.preventDefault();
    setMessage(null);
    const data = new FormData();
    if (banner) data.set("bannerId", String(banner.id));
    if (file) data.set("image", file);
    if (phoneFile) data.set("mobileImage", phoneFile);
    if (removePhone) data.set("removeMobileImage", "true");
    if ((file?.size ?? 0) + (phoneFile?.size ?? 0) > MAX_UPLOAD_BYTES) {
      setMessage({ ok: false, text: ar ? "الصورتان أكبر من أن تُرفعا معاً. انشر واحدة ثم الأخرى." : "Those photos are too large to upload together. Publish one, then the other." });
      return;
    }
    data.set("titleEn", titleEn);
    data.set("titleAr", titleAr);
    startTransition(async () => {
      const result = await saveHeroImageAction(data);
      if (result.success) {
        setFile(null);
        setPhoneFile(null);
      }
      setMessage(
        result.success
          ? { ok: true, text: ar ? "تم النشر على الصفحة الرئيسية." : "Published to your home page." }
          : { ok: false, text: ar ? "تعذر الحفظ. حاول مرة أخرى." : "Could not save. Please try again." },
      );
    });
  }

  function hide() {
    if (!banner) return;
    startTransition(async () => {
      const result = await toggleBannerAction(banner.id);
      setMessage(
        result.success
          ? { ok: true, text: ar ? "تم إخفاء الصورة." : "Photo hidden from the home page." }
          : { ok: false, text: ar ? "تعذر الإخفاء." : "Could not hide the photo." },
      );
    });
  }

  const input = "mt-1 min-h-11 w-full rounded-xl border border-[var(--border-control)] bg-white px-3 text-sm";

  return (
    <section aria-labelledby="hero-image-heading" className="rounded-3xl border border-[var(--border-subtle)] bg-white p-4 shadow-[var(--shadow-card)] md:p-6">
      <div className="flex flex-wrap items-center gap-3">
        <h2 id="hero-image-heading" className="font-serif text-xl">
          {ar ? "صورة الصفحة الرئيسية" : "Home page photo"}
        </h2>
        <span className={`rounded-full px-3 py-1 text-xs font-bold ${live ? "bg-[var(--brand-100)] text-[var(--brand-950)]" : "bg-neutral-100 text-neutral-600"}`}>
          {live ? (ar ? "ظاهرة الآن" : "Live") : ar ? "غير ظاهرة" : "Not showing"}
        </span>
      </div>
      <p className="mt-1 text-sm text-[var(--text-muted)]">
        {ar
          ? "أول ما يراه العميل. ضع صورة عريضة للكمبيوتر، وصورة طولية للموبايل إن أردت. يظهر العنوان فوق الجزء السفلي على الموبايل."
          : "The first thing shoppers see. Add a wide photo for computers and, if the crop looks wrong on phones, a tall one for phones. On phones the headline sits over the lower part."}
      </p>

      <form onSubmit={publish} className="mt-4 grid gap-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <PhotoDrop
            label={ar ? "صورة الكمبيوتر" : "Computer photo"}
            action={shown ? (ar ? "تغيير الصورة" : "Change photo") : ar ? "اختر صورة أو اسحبها هنا" : "Choose a photo or drop it here"}
            hint={ar ? "عريضة، ٢٠٠٠ بكسل أو أكثر" : "Wide, 2000 px or more"}
            onFile={(chosen) => void choose(chosen)}
          />
          <PhotoDrop
            label={ar ? "صورة الموبايل (اختياري)" : "Phone photo (optional)"}
            action={phoneShown ? (ar ? "تغيير صورة الموبايل" : "Change phone photo") : ar ? "اختر صورة طولية" : "Choose a tall photo"}
            hint={ar ? "طولية، ١٠٨٠×١٤٤٠ بكسل" : "Tall, 1080 × 1440 px"}
            onFile={(chosen) => void choose(chosen, true)}
          />
        </div>

        {(shown || phoneShown) && (
          <div className="grid items-start gap-3 sm:grid-cols-[minmax(0,2.5fr)_minmax(0,1fr)]">
            <figure>
              <div className="relative aspect-[2/1] overflow-hidden rounded-2xl bg-neutral-100">
                <Image src={(shown ?? phoneShown)!} alt={ar ? "معاينة على الكمبيوتر" : "Computer preview"} fill sizes="(min-width: 768px) 700px, 100vw" className="object-cover object-[50%_18%]" />
              </div>
              <figcaption className="mt-1 text-xs text-[var(--text-muted)]">{ar ? "على الكمبيوتر" : "On a computer"}</figcaption>
            </figure>
            <figure className="max-w-44">
              <div className="relative aspect-[3/4] overflow-hidden rounded-2xl bg-neutral-100">
                <Image src={(phoneShown ?? shown)!} alt={ar ? "معاينة على الموبايل" : "Phone preview"} fill sizes="176px" className="object-cover object-[50%_18%]" />
              </div>
              <figcaption className="mt-1 text-xs text-[var(--text-muted)]">
                {phoneShown
                  ? ar ? "على الموبايل: صورة الموبايل" : "On a phone: your phone photo"
                  : ar ? "على الموبايل: جزء من صورة الكمبيوتر" : "On a phone: cut from the computer photo"}
              </figcaption>
              {phoneShown && (
                <button type="button" onClick={removePhonePhoto} disabled={pending} className="mt-1 min-h-11 text-sm font-bold underline underline-offset-4 disabled:opacity-50">
                  {ar ? "إزالة صورة الموبايل" : "Remove phone photo"}
                </button>
              )}
            </figure>
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-sm font-semibold">
            {ar ? "العنوان بالإنجليزية" : "Headline in English"}
            <input value={titleEn} onChange={(event) => setTitleEn(event.target.value)} maxLength={200} dir="ltr" className={input} />
          </label>
          <label className="text-sm font-semibold">
            {ar ? "العنوان بالعربية" : "Headline in Arabic"}
            <input value={titleAr} onChange={(event) => setTitleAr(event.target.value)} maxLength={200} dir="rtl" className={input} />
          </label>
        </div>
        <p className="text-xs text-[var(--text-muted)]">
          {ar ? "اترك العنوانين فارغين لعرض الصورة فقط." : "Leave both headlines empty to show the photo only."}
        </p>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="submit"
            disabled={pending || (!file && !banner?.imagePath)}
            className="min-h-11 rounded-full bg-[var(--brand-950)] px-6 text-sm font-bold text-white hover:bg-[var(--brand-700)] disabled:opacity-50"
          >
            {pending ? (ar ? "جاري الحفظ..." : "Saving...") : ar ? "نشر على الصفحة الرئيسية" : "Publish to home page"}
          </button>
          {live && (
            <button type="button" onClick={hide} disabled={pending} className="min-h-11 rounded-full border border-[var(--border-control)] px-5 text-sm font-bold disabled:opacity-50">
              {ar ? "إخفاء" : "Hide from home page"}
            </button>
          )}
          <p role="status" className={`text-sm font-semibold ${message?.ok ? "text-[var(--status-success)]" : "text-[var(--status-danger)]"}`}>
            {message?.text}
          </p>
        </div>
      </form>
    </section>
  );
}
