import type { Route } from "next";
import Link from "next/link";
import { createPublicClient } from "@/lib/supabase/public";
import { hasSupabaseEnvironment } from "@/lib/supabase/config";
import { copy, type Locale } from "@/lib/i18n";
import { getActiveBanners } from "./repository";
import { AnnouncementPopup } from "./announcement-popup";
import { getBannerCtaText, getBannerTitle, localizeBannerUrl } from "./types";

export async function AnnouncementBar({ locale }: { locale: Locale }) {
  let announcements: Awaited<ReturnType<typeof getActiveBanners>> = [];

  if (hasSupabaseEnvironment()) {
    try {
      const supabase = createPublicClient();
      announcements = await getActiveBanners(supabase, "announcement");
    } catch {
      // Silently fall back to static text
    }
  }

  // Fallback: render the existing static announcement
  if (!announcements.length) {
    return (
      <div className="bg-[var(--brand-950)] px-3 py-2 text-center text-xs font-medium text-white">
        {copy[locale].freeShipping}
      </div>
    );
  }

  const popups = announcements
    .filter((banner) => banner.showPopup)
    .map((banner) => ({
      id: banner.id,
      version: banner.updatedAt,
      text: getBannerTitle(banner, locale),
      buttonText: getBannerCtaText(banner, locale),
      href: localizeBannerUrl(banner.ctaUrl, locale),
      bgColor: banner.bgColor,
      textColor: banner.textColor,
      endsAt: banner.endsAt,
    }));
  const popup = popups.length > 0 && <AnnouncementPopup locale={locale} popups={popups} />;

  // Single announcement
  if (announcements.length === 1) {
    const banner = announcements[0];
    const text = getBannerTitle(banner, locale);
    const href = localizeBannerUrl(banner.ctaUrl, locale);
    const content = (
      <span className="inline-block">{text}</span>
    );

    return (
      <>
        {popup}
        <div
          className="px-4 py-2 text-center text-xs font-medium"
          style={{
            backgroundColor: banner.bgColor,
            color: banner.textColor,
          }}
        >
          {href ? (
            <Link href={href as Route} className="underline-offset-2 hover:underline">
              {content}
            </Link>
          ) : (
            content
          )}
        </div>
      </>
    );
  }

  // Multiple announcements — CSS-only rotating ticker. The first one is repeated at
  // the end so the loop never slides out into an empty bar.
  const total = announcements.length;
  const durationPerSlide = 4; // seconds
  const totalDuration = total * durationPerSlide;
  const slides = [...announcements, announcements[0]];
  const step = 100 / slides.length;

  return (
    <>
      {popup}
      {/* Always left to right: the slide moves left, which in an Arabic page would
          otherwise move away from the next announcement. Each text keeps its own direction. */}
      <div
        dir="ltr"
        className="relative overflow-hidden px-4 py-2 text-center text-xs font-medium"
        style={{
          backgroundColor: announcements[0].bgColor,
          color: announcements[0].textColor,
        }}
      >
        <div
          className="announcement-track flex"
          style={{
            animation: `announcementScroll ${totalDuration}s linear infinite`,
            width: `${slides.length * 100}%`,
          }}
        >
          {slides.map((banner, index) => {
            const text = getBannerTitle(banner, locale);
            const href = localizeBannerUrl(banner.ctaUrl, locale);
            const repeat = index === total;
            return (
              <div
                key={repeat ? "repeat" : banner.id}
                dir={locale === "ar" ? "rtl" : "ltr"}
                aria-hidden={repeat || undefined}
                inert={repeat}
                className="flex shrink-0 items-center justify-center"
                style={{ width: `${step}%` }}
              >
                {href ? (
                  <Link
                    href={href as Route}
                    className="underline-offset-2 hover:underline"
                  >
                    {text}
                  </Link>
                ) : (
                  <span>{text}</span>
                )}
              </div>
            );
          })}
        </div>
        <style
          dangerouslySetInnerHTML={{
            __html: `
              @keyframes announcementScroll {
                ${announcements
                  .map((_, i) => {
                    const startPct = (i / total) * 100;
                    const holdPct = ((i + 0.85) / total) * 100;
                    const endPct = ((i + 1) / total) * 100;
                    return `${startPct}% { transform: translateX(-${i * step}%); }
                    ${holdPct}% { transform: translateX(-${i * step}%); }
                    ${endPct}% { transform: translateX(-${(i + 1) * step}%); }`;
                  })
                  .join("\n")}
              }
            `,
          }}
        />
      </div>
    </>
  );
}
