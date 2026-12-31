"use client";

import { useState, useTransition } from "react";
import Image from "next/image";
import { Upload, X } from "lucide-react";
import type { Locale } from "@/lib/i18n";
import { createBannerAction, updateBannerAction } from "@/features/cms/actions";
import { MAX_UPLOAD_BYTES, prepareImage } from "@/features/cms/prepare-image";
import type { BannerType, CmsBanner } from "@/features/cms/types";
import { toDateTimeInput, BANNER_TYPES, getBannerImageUrl, TYPE_LABELS } from "@/features/cms/types";

interface BannerFormProps {
  locale: Locale;
  banner?: CmsBanner | null;
  defaultType?: BannerType;
  onClose: () => void;
  onSuccess: () => void;
}

interface ImageFieldProps {
  locale: Locale;
  name: string;
  removeName: string;
  label: string;
  previewAlt: string;
  initial: string | null;
  boxClass: string;
  hint: string;
}

function ImageField({ locale, name, removeName, label, previewAlt, initial, boxClass, hint }: ImageFieldProps) {
  const ar = locale === "ar";
  const id = `banner-${name}`;
  const [preview, setPreview] = useState(initial);
  const [removed, setRemoved] = useState(false);

  return (
    <div>
      <label htmlFor={id} className="block text-xs font-bold tracking-wider text-neutral-700">
        {label}
      </label>
      {removed && <input type="hidden" name={removeName} value="true" />}
      <div className="mt-2 flex items-center gap-4">
        {/* Stays mounted: removing it after the preview would drop the chosen file. */}
        <input
          id={id}
          type="file"
          name={name}
          accept="image/jpeg,image/png,image/webp"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (!file) return;
            setRemoved(false);
            setPreview(URL.createObjectURL(file));
          }}
          className="sr-only"
        />
        {preview ? (
          <div className={`relative shrink-0 overflow-hidden rounded-md border border-neutral-200 ${boxClass}`}>
            <Image src={preview} alt={previewAlt} fill sizes="96px" className="object-cover" />
            <button
              type="button"
              onClick={() => {
                setPreview(null);
                setRemoved(true);
                const field = document.getElementById(id) as HTMLInputElement | null;
                if (field) field.value = "";
              }}
              aria-label={ar ? `إزالة ${label}` : `Remove ${label}`}
              className="absolute end-1 top-1 rounded-full bg-red-600 p-1 text-white shadow-xs hover:bg-red-700"
            >
              <X size={12} aria-hidden="true" />
            </button>
          </div>
        ) : (
          <label htmlFor={id} className="flex h-24 w-24 shrink-0 cursor-pointer flex-col items-center justify-center rounded-md border border-dashed border-neutral-300 bg-neutral-50 text-neutral-500 hover:bg-neutral-100">
            <Upload size={20} aria-hidden="true" />
            <span className="mt-1 text-xs font-bold">{ar ? "رفع صورة" : "Upload"}</span>
          </label>
        )}
        <div className="text-xs text-neutral-500">
          <p>{hint}</p>
          <p>{ar ? "JPEG أو PNG أو WebP، بحد أقصى ٥ ميجابايت" : "JPEG, PNG or WebP, up to 5 MB"}</p>
        </div>
      </div>
    </div>
  );
}

export function BannerForm({
  locale,
  banner,
  defaultType = "hero",
  onClose,
  onSuccess,
}: BannerFormProps) {
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [type, setType] = useState<BannerType>(banner?.type ?? defaultType);
  const [bgColor, setBgColor] = useState(banner?.bgColor ?? "#073b36");
  const [textColor, setTextColor] = useState(banner?.textColor ?? "#ffffff");
  const [overlayOpacity, setOverlayOpacity] = useState(
    banner?.overlayOpacity ?? 60,
  );

  const ar = locale === "ar";
  const isEditing = Boolean(banner);

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    const formData = new FormData(e.currentTarget);

    // The date pickers give local time; the server expects it with a time zone.
    for (const key of ["startsAt", "endsAt"]) {
      const value = String(formData.get(key) ?? "");
      if (value) formData.set(key, new Date(value).toISOString());
    }

    startTransition(async () => {
      let bytes = 0;
      for (const key of ["image", "mobileImage"]) {
        const image = formData.get(key);
        if (image instanceof File && image.size > 0) {
          const ready = await prepareImage(image);
          bytes += ready.size;
          formData.set(key, ready);
        }
      }
      if (bytes > MAX_UPLOAD_BYTES) {
        setError(ar ? "الصورتان أكبر من أن تُرفعا معاً. استخدم صوراً أصغر." : "Those photos are too large to upload together. Use smaller ones.");
        return;
      }
      const result = isEditing && banner
        ? await updateBannerAction(banner.id, formData)
        : await createBannerAction(formData);

      if (result.success) {
        onSuccess();
        onClose();
      } else {
        setError(result.error ?? (ar ? "حدث خطأ أثناء الحفظ" : "Failed to save banner"));
      }
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-lg border border-black/10 bg-white p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b pb-4">
          <h3 className="font-serif text-2xl text-neutral-900">
            {isEditing
              ? ar
                ? "تعديل البانر"
                : "Edit banner"
              : ar
                ? "إضافة بانر جديد"
                : "Create new banner"}
          </h3>
          <button
            onClick={onClose}
            className="rounded-full p-1 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-700"
          >
            <X size={20} />
          </button>
        </div>

        {error && (
          <div className="mt-4 rounded-md bg-red-50 p-3 text-xs font-medium text-red-700">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-5">
          {/* Type selector */}
          <div>
            <label className="block text-xs font-bold tracking-wider text-neutral-700">
              {ar ? "نوع البانر" : "Banner type"}
            </label>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {BANNER_TYPES.map((t) => (
                <button
                  key={t}
                  type="button"
                  disabled={isEditing}
                  onClick={() => setType(t)}
                  className={`rounded-md border p-2.5 text-xs font-bold transition ${
                    type === t
                      ? "border-[#073b36] bg-[#073b36] text-white"
                      : "border-neutral-200 bg-neutral-50 text-neutral-600 hover:bg-neutral-100"
                  } ${isEditing ? "opacity-60 cursor-not-allowed" : ""}`}
                >
                  {TYPE_LABELS[t][ar ? "ar" : "en"]}
                </button>
              ))}
            </div>
            <input type="hidden" name="type" value={type} />
          </div>

          {/* Bilingual titles */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-bold tracking-wider text-neutral-700">
                {ar ? "العنوان (بالإنجليزية) *" : "Title (English) *"}
              </label>
              <input
                name="titleEn"
                required={type !== "hero"}
                defaultValue={banner?.titleEn ?? ""}
                placeholder="Confidence for every shift"
                className="mt-1.5 w-full rounded-md border border-neutral-300 p-2.5 text-sm focus:border-[#073b36] focus:outline-hidden"
              />
            </div>
            <div>
              <label className="block text-xs font-bold tracking-wider text-neutral-700">
                {ar ? "العنوان (بالعربية) *" : "Title (Arabic) *"}
              </label>
              <input
                name="titleAr"
                required={type !== "hero"}
                dir="rtl"
                defaultValue={banner?.titleAr ?? ""}
                placeholder="ثقة في كل شيفت"
                className="mt-1.5 w-full rounded-md border border-neutral-300 p-2.5 text-sm focus:border-[#073b36] focus:outline-hidden"
              />
            </div>
          </div>

          {/* Bilingual subtitles */}
          {type !== "announcement" && (
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-bold tracking-wider text-neutral-700">
                  {ar ? "العنوان الفرعي (EN)" : "Subtitle / Eyebrow (EN)"}
                </label>
                <input
                  name="subtitleEn"
                  defaultValue={banner?.subtitleEn ?? ""}
                  placeholder="MEDICAL CLOTHING · MADE IN EGYPT"
                  className="mt-1.5 w-full rounded-md border border-neutral-300 p-2.5 text-sm focus:border-[#073b36] focus:outline-hidden"
                />
              </div>
              <div>
                <label className="block text-xs font-bold tracking-wider text-neutral-700">
                  {ar ? "العنوان الفرعي (AR)" : "Subtitle / Eyebrow (AR)"}
                </label>
                <input
                  name="subtitleAr"
                  dir="rtl"
                  defaultValue={banner?.subtitleAr ?? ""}
                  placeholder="ملابس طبية · صناعة مصرية"
                  className="mt-1.5 w-full rounded-md border border-neutral-300 p-2.5 text-sm focus:border-[#073b36] focus:outline-hidden"
                />
              </div>
            </div>
          )}

          {/* Bilingual body */}
          {type !== "announcement" && (
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-bold tracking-wider text-neutral-700">
                  {ar ? "نص الوصف (EN)" : "Body text (EN)"}
                </label>
                <textarea
                  name="bodyEn"
                  rows={3}
                  defaultValue={banner?.bodyEn ?? ""}
                  placeholder="Premium scrubs made in our own factory..."
                  className="mt-1.5 w-full rounded-md border border-neutral-300 p-2.5 text-sm focus:border-[#073b36] focus:outline-hidden"
                />
              </div>
              <div>
                <label className="block text-xs font-bold tracking-wider text-neutral-700">
                  {ar ? "نص الوصف (AR)" : "Body text (AR)"}
                </label>
                <textarea
                  name="bodyAr"
                  rows={3}
                  dir="rtl"
                  defaultValue={banner?.bodyAr ?? ""}
                  placeholder="سكراب عالي الجودة من مصنعنا..."
                  className="mt-1.5 w-full rounded-md border border-neutral-300 p-2.5 text-sm focus:border-[#073b36] focus:outline-hidden"
                />
              </div>
            </div>
          )}

          {/* Primary CTA */}
          <div className="rounded-md border border-neutral-200 bg-neutral-50/50 p-4">
            <h4 className="text-xs font-bold tracking-wider text-neutral-800">
              {ar ? "زر الإجراء الرئيسي (Primary CTA)" : "Primary Call-to-Action"}
            </h4>
            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              <div>
                <label className="block text-xs font-bold text-neutral-500">
                  {ar ? "النص (EN)" : "Text (EN)"}
                </label>
                <input
                  name="ctaTextEn"
                  defaultValue={banner?.ctaTextEn ?? ""}
                  placeholder="Shop Women"
                  className="mt-1 w-full rounded-md border border-neutral-300 p-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-neutral-500">
                  {ar ? "النص (AR)" : "Text (AR)"}
                </label>
                <input
                  name="ctaTextAr"
                  dir="rtl"
                  defaultValue={banner?.ctaTextAr ?? ""}
                  placeholder="تسوقي الحريمي"
                  className="mt-1 w-full rounded-md border border-neutral-300 p-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-neutral-500">
                  {ar ? "الرابط" : "Link URL"}
                </label>
                <input
                  name="ctaUrl"
                  defaultValue={banner?.ctaUrl ?? ""}
                  placeholder="/en/shop?category=women"
                  className="mt-1 w-full rounded-md border border-neutral-300 p-2 text-xs"
                />
              </div>
            </div>
          </div>

          {/* Pop-up (announcements only) */}
          {type === "announcement" && (
            <div className="rounded-md border border-neutral-200 bg-neutral-50/50 p-4">
              <label className="flex min-h-6 items-center gap-2 text-sm font-bold text-neutral-800">
                <input type="checkbox" name="showPopup" defaultChecked={banner?.showPopup ?? false} className="size-4" />
                {ar ? "إظهاره أيضاً كنافذة منبثقة" : "Also show as a pop-up"}
              </label>
              <p className="mt-1.5 text-xs text-neutral-500">
                {ar
                  ? "يبقى في الشريط العلوي، ويظهر مرة واحدة لكل زائر في نافذة منبثقة. إذا أضفت رابطاً ظهر زر بنص الزر الرئيسي."
                  : "It stays in the top bar and also opens once for each visitor. With a link, the pop-up has a button using the button text above."}
              </p>
            </div>
          )}

          {/* Secondary CTA (hero/promo only) */}
          {type !== "announcement" && (
            <div className="rounded-md border border-neutral-200 bg-neutral-50/50 p-4">
              <h4 className="text-xs font-bold tracking-wider text-neutral-800">
                {ar ? "زر الإجراء الثانوي (Secondary CTA)" : "Secondary Call-to-Action"}
              </h4>
              <div className="mt-3 grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-bold text-neutral-500">
                    {ar ? "النص (EN)" : "Text (EN)"}
                  </label>
                  <input
                    name="secondaryCtaTextEn"
                    defaultValue={banner?.secondaryCtaTextEn ?? ""}
                    placeholder="Shop Men"
                    className="mt-1 w-full rounded-md border border-neutral-300 p-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-neutral-500">
                    {ar ? "النص (AR)" : "Text (AR)"}
                  </label>
                  <input
                    name="secondaryCtaTextAr"
                    dir="rtl"
                    defaultValue={banner?.secondaryCtaTextAr ?? ""}
                    placeholder="تسوق الرجالي"
                    className="mt-1 w-full rounded-md border border-neutral-300 p-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-neutral-500">
                    {ar ? "الرابط" : "Link URL"}
                  </label>
                  <input
                    name="secondaryCtaUrl"
                    defaultValue={banner?.secondaryCtaUrl ?? ""}
                    placeholder="/en/shop?category=men"
                    className="mt-1 w-full rounded-md border border-neutral-300 p-2 text-xs"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Image upload (hero / promo) */}
          {type !== "announcement" && (
            <div className="grid gap-4">
              <ImageField
                locale={locale}
                name="image"
                removeName="removeImage"
                label={ar ? "صورة الكمبيوتر" : "Computer image"}
                previewAlt="Banner preview"
                initial={getBannerImageUrl(banner?.imagePath ?? null)}
                boxClass="size-24"
                hint={
                  type === "hero"
                    ? ar ? "المقاس المقترح: 1920×1080 بكسل" : "Recommended: 1920×1080 px"
                    : ar ? "المقاس المقترح: 800×800 بكسل" : "Recommended: 800×800 px"
                }
              />
              <ImageField
                locale={locale}
                name="mobileImage"
                removeName="removeMobileImage"
                label={ar ? "صورة الموبايل (اختياري)" : "Phone image (optional)"}
                previewAlt="Phone image preview"
                initial={getBannerImageUrl(banner?.mobileImagePath ?? null)}
                boxClass="aspect-[3/4] w-24"
                hint={
                  ar
                    ? "صورة طولية، 1080×1440 بكسل. بدونها يعرض الموبايل جزءاً من صورة الكمبيوتر."
                    : "Tall photo, 1080×1440 px. Without it, phones show a crop of the computer image."
                }
              />
            </div>
          )}

          {/* Visual styling: background & text colors */}
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-bold tracking-wider text-neutral-700">
                {ar ? "لون الخلفية" : "Background color"}
              </label>
              <div className="mt-1.5 flex items-center gap-2">
                <input
                  type="color"
                  value={bgColor}
                  onChange={(e) => setBgColor(e.target.value)}
                  className="size-9 cursor-pointer rounded-md border border-neutral-300 p-0.5"
                />
                <input
                  name="bgColor"
                  value={bgColor}
                  onChange={(e) => setBgColor(e.target.value)}
                  className="w-full rounded-md border border-neutral-300 p-2 text-xs"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold tracking-wider text-neutral-700">
                {ar ? "لون النص" : "Text color"}
              </label>
              <div className="mt-1.5 flex items-center gap-2">
                <input
                  type="color"
                  value={textColor}
                  onChange={(e) => setTextColor(e.target.value)}
                  className="size-9 cursor-pointer rounded-md border border-neutral-300 p-0.5"
                />
                <input
                  name="textColor"
                  value={textColor}
                  onChange={(e) => setTextColor(e.target.value)}
                  className="w-full rounded-md border border-neutral-300 p-2 text-xs"
                />
              </div>
            </div>

            {type === "hero" && (
              <div>
                <label className="block text-xs font-bold tracking-wider text-neutral-700">
                  {ar ? `شفافية التظليل (${overlayOpacity}%)` : `Overlay opacity (${overlayOpacity}%)`}
                </label>
                <input
                  type="range"
                  name="overlayOpacity"
                  min="0"
                  max="100"
                  value={overlayOpacity}
                  onChange={(e) => setOverlayOpacity(Number(e.target.value))}
                  className="mt-3 w-full"
                />
              </div>
            )}
          </div>

          {/* Schedule */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-bold tracking-wider text-neutral-700">
                {ar ? "تاريخ البدء (اختياري)" : "Starts at (optional)"}
              </label>
              <input
                type="datetime-local"
                name="startsAt"
                defaultValue={
                  toDateTimeInput(banner?.startsAt)
                }
                className="mt-1.5 w-full rounded-md border border-neutral-300 p-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-bold tracking-wider text-neutral-700">
                {ar ? "تاريخ الانتهاء (اختياري)" : "Ends at (optional)"}
              </label>
              <input
                type="datetime-local"
                name="endsAt"
                defaultValue={
                  toDateTimeInput(banner?.endsAt)
                }
                className="mt-1.5 w-full rounded-md border border-neutral-300 p-2 text-xs"
              />
            </div>
          </div>

          {/* Active toggle */}
          <div className="flex items-center gap-2">
            <input
              type="checkbox"
              id="isActive"
              name="isActive"
              defaultChecked={banner ? banner.isActive : true}
              className="size-4 rounded-sm border-neutral-300 text-[#073b36] focus:ring-[#073b36]"
            />
            <label htmlFor="isActive" className="text-xs font-medium text-neutral-700">
              {ar ? "تفعيل البانر فور الحفظ" : "Active (visible on storefront when scheduled)"}
            </label>
          </div>

          {/* Form actions */}
          <div className="flex justify-end gap-3 border-t pt-4">
            <button
              type="button"
              onClick={onClose}
              disabled={isPending}
              className="rounded-md border border-neutral-300 px-4 py-2.5 text-xs font-bold tracking-wider text-neutral-700 hover:bg-neutral-50"
            >
              {ar ? "إلغاء" : "Cancel"}
            </button>
            <button
              type="submit"
              disabled={isPending}
              className="rounded-md bg-[#073b36] px-6 py-2.5 text-xs font-bold tracking-wider text-white hover:bg-[#062f2b] disabled:opacity-50"
            >
              {isPending
                ? ar
                  ? "جاري الحفظ..."
                  : "Saving..."
                : isEditing
                  ? ar
                    ? "تحديث البانر"
                    : "Update banner"
                  : ar
                    ? "إنشاء البانر"
                    : "Create banner"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
