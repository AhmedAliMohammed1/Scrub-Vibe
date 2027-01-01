"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { BadgeCheck, ChevronLeft, ChevronRight, Pause, Play, Quote } from "lucide-react";
import { ReviewStars } from "@/features/reviews/review-stars";
import type { Locale } from "@/lib/i18n";
import type { WallReview } from "./types";

const STEP_MS = 4500;

/** A strip of reviews that moves by itself and can be swiped, stepped or stopped. */
export function ReviewWall({ reviews, locale }: { reviews: WallReview[]; locale: Locale }) {
  const ar = locale === "ar";
  const section = useRef<HTMLElement>(null);
  const strip = useRef<HTMLUListElement>(null);
  const [stopped, setStopped] = useState(false);
  // Moving waits while someone is looking closely: pointer, keyboard or a playing video.
  const held = useRef({ pointer: false, focus: false, video: false, hidden: false });

  function step(direction: 1 | -1) {
    const list = strip.current;
    const card = list?.firstElementChild as HTMLElement | null;
    if (!list || !card) return;
    const rtl = getComputedStyle(list).direction === "rtl" ? -1 : 1;
    const travelled = Math.abs(list.scrollLeft);
    const end = list.scrollWidth - list.clientWidth;
    if (direction === 1 && travelled >= end - 2) list.scrollTo({ left: 0, behavior: "smooth" });
    else if (direction === -1 && travelled <= 2) list.scrollTo({ left: end * rtl, behavior: "smooth" });
    else list.scrollBy({ left: (card.offsetWidth + 16) * direction * rtl, behavior: "smooth" });
  }

  // The strip waits while the keyboard is on an arrow. A mouse click on one does not stop it.
  const arrow = {
    onFocus: (event: React.FocusEvent<HTMLButtonElement>) => (held.current.focus = event.target.matches(":focus-visible")),
    onBlur: () => (held.current.focus = false),
  };

  useEffect(() => {
    if (stopped || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const watcher =
      typeof IntersectionObserver === "undefined"
        ? null
        : new IntersectionObserver(([entry]) => {
            held.current.hidden = !entry.isIntersecting;
          });
    if (section.current) watcher?.observe(section.current);
    const timer = setInterval(() => {
      if (!Object.values(held.current).some(Boolean) && !document.hidden) step(1);
    }, STEP_MS);
    return () => {
      clearInterval(timer);
      watcher?.disconnect();
    };
  }, [stopped]);

  if (reviews.length === 0) return null;
  const control = "grid size-11 place-items-center rounded-full border border-[var(--brand-950)] text-[var(--brand-950)] transition-colors hover:bg-white";

  return (
    <section ref={section} aria-labelledby="review-wall-heading" className="reveal mx-auto max-w-[1440px] px-3 pb-10 sm:px-6 md:pb-16 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4 px-1">
        <h2 id="review-wall-heading" className="text-balance font-serif text-2xl md:text-4xl">
          {ar ? "آراء عملائنا" : "What our customers say"}
        </h2>
        {reviews.length > 1 && (
          <div className="flex gap-2">
            <button type="button" {...arrow} className={control} onClick={() => step(-1)} aria-label={ar ? "الرأي السابق" : "Previous review"}>
              <ChevronLeft size={20} className="rtl:-scale-x-100" aria-hidden="true" />
            </button>
            <button
              type="button"
              className={`${control} motion-reduce:hidden`}
              onClick={() => setStopped((value) => !value)}
              aria-label={stopped ? (ar ? "تشغيل الحركة" : "Start moving") : ar ? "إيقاف الحركة" : "Stop moving"}
            >
              {stopped ? <Play size={18} aria-hidden="true" /> : <Pause size={18} aria-hidden="true" />}
            </button>
            <button type="button" {...arrow} className={control} onClick={() => step(1)} aria-label={ar ? "الرأي التالي" : "Next review"}>
              <ChevronRight size={20} className="rtl:-scale-x-100" aria-hidden="true" />
            </button>
          </div>
        )}
      </div>

      <ul
        ref={strip}
        className="mt-4 flex snap-x snap-mandatory gap-4 overflow-x-auto overscroll-x-contain pb-2 [scrollbar-width:none] md:mt-6 [&::-webkit-scrollbar]:hidden"
        onPointerEnter={() => (held.current.pointer = true)}
        onPointerLeave={() => (held.current.pointer = false)}
        onPointerCancel={() => (held.current.pointer = false)}
        onFocus={() => (held.current.focus = true)}
        onBlur={() => (held.current.focus = false)}
        // Media events do not bubble, so they are caught on the way down.
        onPlayCapture={(event) => {
          held.current.video = true;
          strip.current?.querySelectorAll("video").forEach((video) => video !== event.target && video.pause());
        }}
        onPauseCapture={() => {
          held.current.video = [...(strip.current?.querySelectorAll("video") ?? [])].some((video) => !video.paused);
        }}
        onEndedCapture={() => (held.current.video = false)}
      >
        {reviews.map((review) => (
          <ReviewCard key={review.key} review={review} ar={ar} />
        ))}
      </ul>
    </section>
  );
}

function ReviewCard({ review, ar }: { review: WallReview; ar: boolean }) {
  const [open, setOpen] = useState(false);
  const { name, title, text, rating, imageUrl, videoUrl, verified } = review;
  const media = videoUrl || imageUrl;
  const long = (text?.length ?? 0) > (media ? 110 : 260);
  const who = name || (ar ? "عميل سكراب فايب" : "Scrub Vibe customer");

  return (
    <li className="flex w-[82%] shrink-0 snap-start flex-col overflow-hidden rounded-3xl bg-white shadow-[var(--shadow-card)] sm:w-[46%] lg:w-[31%] xl:w-[23.5%]">
      {videoUrl ? (
        <video
          // The photo, when there is one, is the video's cover.
          src={imageUrl ? videoUrl : `${videoUrl}#t=0.1`}
          poster={imageUrl ?? undefined}
          controls
          playsInline
          preload={imageUrl ? "none" : "metadata"}
          aria-label={ar ? `فيديو من ${who}` : `Video from ${who}`}
          className="aspect-[4/5] w-full bg-black object-contain"
        />
      ) : imageUrl ? (
        <a href={imageUrl} target="_blank" rel="noreferrer" className="relative block aspect-[4/5] w-full bg-[#ebe9e4]">
          {/* Shown whole, so a screenshot of a message stays readable. */}
          <Image src={imageUrl} alt={ar ? `صورة من ${who}` : `Photo from ${who}`} fill sizes="(min-width: 1280px) 330px, (min-width: 640px) 46vw, 82vw" className="object-contain" />
        </a>
      ) : null}
      <div className="flex flex-1 flex-col gap-3 p-5">
        {!media && <Quote size={28} className="text-[var(--brand-700)] rtl:-scale-x-100" aria-hidden="true" />}
        {rating ? <ReviewStars rating={rating} label={ar ? `${rating} من 5` : `${rating} out of 5`} size={18} /> : null}
        {title && <h3 dir="auto" className="break-words text-base font-bold">{title}</h3>}
        {text && (
          <div>
            <p dir="auto" className={`whitespace-pre-line break-words text-base leading-relaxed ${open ? "" : media ? "line-clamp-3" : "line-clamp-[8]"}`}>
              {text}
            </p>
            {long && (
              <button type="button" aria-expanded={open} onClick={() => setOpen((value) => !value)} className="min-h-11 text-sm font-bold underline underline-offset-4">
                {open ? (ar ? "أقل" : "Show less") : ar ? "اقرأ المزيد" : "Read more"}
              </button>
            )}
          </div>
        )}
        <p className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
          <strong className="min-w-0 break-words">{who}</strong>
          {verified && (
            <span className="inline-flex items-center gap-1 text-[var(--brand-700)]">
              <BadgeCheck size={16} aria-hidden="true" />
              {ar ? "شراء موثّق" : "Verified purchase"}
            </span>
          )}
        </p>
      </div>
    </li>
  );
}
