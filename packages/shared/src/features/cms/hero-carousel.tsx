"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Route } from "next";
import Link from "next/link";
import { Pause, Play } from "lucide-react";
import type { Locale } from "@/lib/i18n";
import type { CmsBanner } from "./types";
import { BannerImage } from "./banner-image";
import {
  getBannerTitle,
  getBannerSubtitle,
  getBannerBody,
  getBannerCtaText,
  getBannerSecondaryCtaText,
  getBannerImageUrl,
  localizeBannerUrl,
} from "./types";

interface HeroCarouselProps {
  banners: CmsBanner[];
  locale: Locale;
}

export function HeroCarousel({ banners, locale }: HeroCarouselProps) {
  const [current, setCurrent] = useState(0);
  const [paused, setPaused] = useState(false);
  const [autoPlay, setAutoPlay] = useState(true);
  const [reducedMotion, setReducedMotion] = useState(false);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const total = banners.length;

  const resetTimer = useCallback(() => {
    if (timerRef.current) clearInterval(timerRef.current);
    if (total > 1 && autoPlay && !paused && !reducedMotion) {
      timerRef.current = setInterval(() => {
        setCurrent((prev) => (prev + 1) % total);
      }, 6000);
    }
  }, [autoPlay, paused, reducedMotion, total]);

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReducedMotion(media.matches);
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    resetTimer();
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [resetTimer]);

  const goTo = (index: number) => {
    setCurrent(index);
    resetTimer();
  };

  const banner = banners[current];
  if (!banner) return null;

  const ar = locale === "ar";
  const title = getBannerTitle(banner, locale);
  const subtitle = getBannerSubtitle(banner, locale);
  const body = getBannerBody(banner, locale);
  const ctaText = getBannerCtaText(banner, locale);
  const secondaryCtaText = getBannerSecondaryCtaText(banner, locale);
  const phoneUrl = getBannerImageUrl(banner.mobileImagePath);
  const imageUrl = getBannerImageUrl(banner.imagePath) ?? phoneUrl;
  const ctaUrl = localizeBannerUrl(banner.ctaUrl, locale);
  const secondaryCtaUrl = localizeBannerUrl(banner.secondaryCtaUrl, locale);
  // No headline means the photo speaks for itself; any smaller text is kept but not shown.
  const hasText = Boolean(title);
  const shade = `${banner.bgColor}${Math.round(banner.overlayOpacity * 2.55).toString(16).padStart(2, "0")}`;
  const fallbackTitle = ar ? "ملابس سكراب فايب الطبية" : "Scrub Vibe medical scrubs";

  return (
    <section
      className="mx-auto max-w-[1440px] px-3 pt-3 sm:px-6 lg:px-8 lg:pt-4"
      aria-roledescription="carousel"
      aria-label={ar ? "عروض سكراب فايب" : "Scrub Vibe highlights"}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setPaused(false); }}
    >
      <div
        className="relative isolate h-[min(125vw,620px)] overflow-hidden rounded-3xl md:h-[clamp(420px,48vw,680px)]"
        style={{ backgroundColor: banner.bgColor }}
      >
        {imageUrl && (
          <BannerImage
            key={banner.id}
            src={imageUrl}
            phoneSrc={phoneUrl}
            alt={title || fallbackTitle}
            priority
            sizes="(min-width: 1440px) 1376px, 100vw"
            className="-z-10 object-cover object-[50%_18%]"
          />
        )}

        {hasText ? (
          <>
            {/* Shade from below on phones, from the text side on wider screens. */}
            <div className="absolute inset-0 -z-10 md:hidden" style={{ backgroundImage: `linear-gradient(to top, ${shade}, ${banner.bgColor}55 45%, transparent 70%)` }} />
            <div className="absolute inset-0 -z-10 hidden md:block" style={{ backgroundImage: `linear-gradient(to ${ar ? "left" : "right"}, ${shade}, ${banner.bgColor}66 45%, transparent 70%)` }} />
            <div className="flex h-full items-end p-5 pb-14 sm:p-8 sm:pb-16 md:items-center md:p-14">
              <div className="max-w-xl" style={{ color: banner.textColor }}>
                {subtitle && <p className="eyebrow mb-2" style={{ color: banner.textColor }}>{subtitle}</p>}
                <h1 className="hero-title">{title}</h1>
                {body && <p className="mt-3 line-clamp-3 max-w-md text-base leading-relaxed md:mt-5 md:text-lg">{body}</p>}
                <div className="mt-5 flex flex-wrap gap-3 md:mt-7">
                  {ctaText && ctaUrl && (
                    <Link href={ctaUrl as Route} className="inline-flex min-h-12 items-center rounded-full px-7 text-base font-bold transition-transform hover:scale-[1.03]" style={{ backgroundColor: banner.textColor, color: banner.bgColor }}>
                      {ctaText}
                    </Link>
                  )}
                  {secondaryCtaText && secondaryCtaUrl && (
                    <Link href={secondaryCtaUrl as Route} className="inline-flex min-h-12 items-center rounded-full border border-white/40 bg-white/15 px-6 text-base font-bold backdrop-blur-md hover:bg-white/25">
                      {secondaryCtaText}
                    </Link>
                  )}
                </div>
              </div>
            </div>
          </>
        ) : (
          <Link href={(ctaUrl ?? `/${locale}/shop`) as Route} className="absolute inset-0">
            <h1 className="sr-only">{fallbackTitle}</h1>
          </Link>
        )}

        {total > 1 && (
          <div className="absolute bottom-3 end-3 z-10 flex items-center rounded-full bg-black/35 px-1 text-white backdrop-blur-md">
            {!reducedMotion && (
              <button
                type="button"
                onClick={() => setAutoPlay((value) => !value)}
                aria-label={ar ? (autoPlay ? "إيقاف العرض التلقائي" : "تشغيل العرض التلقائي") : autoPlay ? "Pause slideshow" : "Start slideshow"}
                className="grid size-11 place-items-center"
              >
                {autoPlay ? <Pause size={14} aria-hidden="true" /> : <Play size={14} aria-hidden="true" />}
              </button>
            )}
            {banners.map((_, i) => (
              <button
                key={i}
                type="button"
                onClick={() => goTo(i)}
                aria-label={ar ? `الشريحة ${i + 1}` : `Slide ${i + 1}`}
                aria-pressed={i === current}
                className="grid h-11 min-w-6 place-items-center px-1"
              >
                <span aria-hidden="true" className={`h-2 rounded-full transition-[width,background-color] ${i === current ? "w-6 bg-white" : "w-2 bg-white/50"}`} />
              </button>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
