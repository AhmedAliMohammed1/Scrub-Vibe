"use client";

import { useState, useTransition } from "react";
import Image from "next/image";
import { Eye, EyeOff, Trash2, Video } from "lucide-react";
import { isPicture, isVideo } from "@/features/cms/file-kind";
import { prepareImage } from "@/features/cms/prepare-image";
import { createReviewUploadAction, deleteStoreReviewAction, saveStoreReviewAction, showStoreReviewAction } from "@/features/reviews/store-review-actions";
import { REVIEW_BUCKET, REVIEW_FILE_TYPES, REVIEW_IMAGE_BYTES, REVIEW_VIDEO_BYTES, reviewMediaUrl, type StoreReview } from "@/features/review-wall/types";
import type { Locale } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/client";

const IMAGE_ACCEPT = Object.keys(REVIEW_FILE_TYPES).filter((type) => type.startsWith("image/")).join(",");
const VIDEO_ACCEPT = Object.keys(REVIEW_FILE_TYPES).filter((type) => type.startsWith("video/")).join(",");

async function upload(file: File) {
  const target = await createReviewUploadAction(file.type);
  if (!target) throw new Error("no upload address");
  const { error } = await createClient().storage.from(REVIEW_BUCKET).uploadToSignedUrl(target.path, target.token, file, { contentType: file.type });
  if (error) throw error;
  return target.path;
}

/** Staff post reviews here: words, a photo, a video, or any of them together. */
export function StoreReviewsCard({ locale, reviews }: { locale: Locale; reviews: StoreReview[] }) {
  const ar = locale === "ar";
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();
  const fail = (text: string) => setMessage({ ok: false, text });

  function publish(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const text = String(data.get("text") ?? "").trim();
    const image = data.get("image") as File | null;
    const video = data.get("video") as File | null;
    setMessage(null);
    if (!text && !image?.size && !video?.size) return fail(ar ? "اكتب كلام أو اختار صورة أو فيديو." : "Write something, or choose a photo or a video.");
    if (video?.size && !(video.type in REVIEW_FILE_TYPES)) return fail(ar ? "الفيديو لازم يكون MP4 أو WebM أو MOV." : "The video must be MP4, WebM or MOV.");
    if (video && video.size > REVIEW_VIDEO_BYTES) return fail(ar ? "الفيديو أكبر من ٥٠ ميجابايت." : "That video is larger than 50 MB.");

    startTransition(async () => {
      try {
        const photo = image?.size ? await prepareImage(image) : null;
        if (photo && (!(photo.type in REVIEW_FILE_TYPES) || photo.size > REVIEW_IMAGE_BYTES || !(await isPicture(photo)))) {
          return fail(ar ? "اختار صورة JPG أو PNG أو WebP أقل من ٥ ميجابايت." : "Choose a JPG, PNG or WebP photo under 5 MB.");
        }
        // Both files are checked before either is uploaded.
        if (video?.size && !(await isVideo(video))) return fail(ar ? "الملف ده مش فيديو. اختار فيديو تاني." : "That file is not a video. Choose another.");
        const result = await saveStoreReviewAction({
          name: String(data.get("name") ?? ""),
          text,
          rating: Number(data.get("rating")) || null,
          imagePath: photo ? await upload(photo) : null,
          videoPath: video?.size ? await upload(video) : null,
        });
        if (!result.success) return fail(ar ? "تعذر الحفظ. حاول مرة أخرى." : "Could not save. Please try again.");
        form.reset();
        setMessage({ ok: true, text: ar ? "اتنشر على الصفحة الرئيسية." : "Published to your home page." });
      } catch {
        fail(ar ? "تعذر رفع الملف. حاول مرة أخرى." : "Could not upload the file. Please try again.");
      }
    });
  }

  function change(work: () => Promise<{ success: boolean }>) {
    setMessage(null);
    startTransition(async () => {
      const result = await work().catch(() => ({ success: false }));
      if (!result.success) fail(ar ? "تعذر الحفظ. حاول مرة أخرى." : "Could not save. Please try again.");
    });
  }

  const input = "mt-1 w-full rounded-xl border border-[var(--border-control)] bg-white px-3 text-sm font-normal";
  const small = "inline-flex min-h-11 items-center gap-2 px-2 text-sm font-bold underline underline-offset-4 disabled:opacity-50";

  // One column that cannot grow past the page, whatever a review contains.
  return (
    <div className="grid grid-cols-1 gap-5">
      <form onSubmit={publish} className="grid gap-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-sm font-semibold">
            {ar ? "اسم العميل (اختياري)" : "Customer name (optional)"}
            <input name="name" maxLength={80} autoComplete="off" dir="auto" className={`${input} min-h-11`} />
          </label>
          <label className="text-sm font-semibold">
            {ar ? "النجوم (اختياري)" : "Stars (optional)"}
            <select name="rating" defaultValue="" className={`${input} min-h-11`}>
              <option value="">{ar ? "من غير نجوم" : "No stars"}</option>
              {[5, 4, 3, 2, 1].map((rating) => (
                <option key={rating} value={rating}>{ar ? `${rating} من 5` : `${rating} out of 5`}</option>
              ))}
            </select>
          </label>
        </div>
        <label className="text-sm font-semibold">
          {ar ? "الكلام (اختياري)" : "Words (optional)"}
          <textarea name="text" maxLength={1000} rows={4} dir="auto" className={`${input} py-2 leading-relaxed`} />
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-sm font-semibold">
            {ar ? "صورة (لحد ٥ ميجا)" : "Photo (up to 5 MB)"}
            <input type="file" name="image" accept={IMAGE_ACCEPT} className={`${input} min-h-11 py-2`} />
          </label>
          <label className="text-sm font-semibold">
            {ar ? "فيديو (لحد ٥٠ ميجا)" : "Video (up to 50 MB)"}
            <input type="file" name="video" accept={VIDEO_ACCEPT} className={`${input} min-h-11 py-2`} />
          </label>
        </div>
        <p className="text-sm text-[var(--text-muted)]">
          {ar ? "لو اخترت صورة مع الفيديو، الصورة هتبقى غلاف الفيديو." : "With both a photo and a video, the photo is the video's cover."}
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" disabled={pending} className="min-h-11 rounded-full bg-[var(--brand-950)] px-6 text-sm font-bold text-white hover:bg-[var(--brand-700)] disabled:opacity-50">
            {pending ? (ar ? "جاري الحفظ…" : "Saving…") : ar ? "نشر الرأي" : "Publish review"}
          </button>
          <p role="status" className={`text-sm font-semibold ${message?.ok ? "text-[var(--status-success)]" : "text-[var(--status-danger)]"}`}>
            {message?.text}
          </p>
        </div>
      </form>

      {reviews.length > 0 && (
        <ul className="grid grid-cols-1 gap-2">
          {reviews.map((review) => {
            const image = reviewMediaUrl(review.image_path);
            const who = review.reviewer_name || (ar ? "من غير اسم" : "No name");
            return (
              <li key={review.id} className="flex min-w-0 flex-wrap items-center gap-3 rounded-2xl border border-[var(--border-subtle)] p-2">
                <span className="relative grid size-14 shrink-0 place-items-center overflow-hidden rounded-xl bg-neutral-100">
                  {image ? <Image src={image} alt="" fill sizes="56px" className="object-cover" /> : review.video_path ? <Video size={20} aria-label={ar ? "فيديو" : "Video"} /> : null}
                </span>
                <span className="min-w-0 flex-1 basis-40">
                  <strong className="block truncate text-sm">{who}{review.is_active ? "" : ar ? " · مخفي" : " · Hidden"}</strong>
                  <span dir="auto" className="block truncate text-sm text-[var(--text-muted)]">
                    {review.body ?? (review.video_path ? (ar ? "فيديو" : "Video") : ar ? "صورة" : "Photo")}
                  </span>
                </span>
                <button type="button" disabled={pending} className={small} onClick={() => change(() => showStoreReviewAction(review.id, !review.is_active))}>
                  {review.is_active ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
                  {review.is_active ? (ar ? "إخفاء" : "Hide") : ar ? "إظهار" : "Show"}
                </button>
                <button
                  type="button"
                  disabled={pending}
                  className={`${small} text-[var(--status-danger)]`}
                  onClick={() => {
                    if (window.confirm(ar ? "تمسح الرأي ده نهائي؟" : "Delete this review for good?")) change(() => deleteStoreReviewAction(review.id));
                  }}
                >
                  <Trash2 size={16} aria-hidden="true" />
                  {ar ? "مسح" : "Delete"}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
