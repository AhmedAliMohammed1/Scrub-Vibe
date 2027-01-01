import type { Route } from "next";
import Link from "next/link";
import { ArrowUpRight, BadgeCheck } from "lucide-react";
import type { Locale } from "@/lib/i18n";
import { BannerImage } from "./banner-image";
import { splitBody } from "./quality";
import { localizeBannerUrl } from "./types";

type Action = { text: string | null | undefined; url: string | null | undefined };

/** A photo beside a headline, a few lines and a checklist. Staff write all of it. */
export function QualityBlock({
  id,
  locale,
  eyebrow,
  title,
  body,
  primary,
  secondary,
  imageSrc,
  phoneSrc,
  bgColor,
  textColor,
  imageLast = false,
}: {
  id: string;
  locale: Locale;
  eyebrow: string | null;
  title: string;
  body: string | null;
  primary: Action;
  secondary: Action;
  imageSrc: string;
  phoneSrc?: string | null;
  bgColor: string;
  textColor: string;
  imageLast?: boolean;
}) {
  const first = localizeBannerUrl(primary.url ?? null, locale);
  const second = localizeBannerUrl(secondary.url ?? null, locale);

  return (
    <section id={id} className="reveal mx-auto max-w-[1440px] scroll-mt-24 px-3 pb-10 sm:px-6 md:pb-16 lg:px-8">
      <div className="grid overflow-hidden rounded-3xl md:grid-cols-2" style={{ backgroundColor: bgColor, color: textColor }}>
        <div className={`relative aspect-[4/5] sm:aspect-[4/3] md:aspect-auto md:min-h-[560px] ${imageLast ? "md:order-2" : ""}`}>
          <BannerImage src={imageSrc} phoneSrc={phoneSrc} alt={title} sizes="(min-width: 768px) 50vw, 100vw" className="object-cover object-[50%_25%]" />
        </div>
        <div className="flex min-w-0 items-center p-6 sm:p-10 lg:p-16">
          <div className="min-w-0 max-w-xl">
            {eyebrow && <p className="eyebrow opacity-80">{eyebrow}</p>}
            <h2 className="mt-2 text-balance break-words font-serif text-3xl leading-tight md:text-4xl xl:text-5xl">{title}</h2>
            {splitBody(body).map((block, index) =>
              block.ticked ? (
                <ul key={index} className="mt-6 grid gap-3">
                  {block.lines.map((text, line) => (
                    <li key={line} className="flex items-start gap-3 text-base font-semibold">
                      <BadgeCheck size={22} strokeWidth={1.7} className="mt-0.5 shrink-0 opacity-80" aria-hidden="true" />
                      <span className="min-w-0 break-words">{text}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                block.lines.map((text, line) => (
                  <p key={`${index}-${line}`} className="mt-4 break-words text-base leading-relaxed opacity-90">
                    {text}
                  </p>
                ))
              ),
            )}
            <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-2">
              {primary.text && first && (
                <Link href={first as Route} className="inline-flex min-h-12 items-center gap-2 rounded-full bg-white px-7 text-base font-bold text-[var(--brand-950)] transition-colors hover:bg-[var(--brand-100)]">
                  {primary.text}
                  <ArrowUpRight size={18} className="rtl:-scale-x-100" aria-hidden="true" />
                </Link>
              )}
              {secondary.text && second && (
                <Link href={second as Route} className="inline-flex min-h-12 items-center text-base font-bold underline underline-offset-4 hover:no-underline">
                  {secondary.text}
                </Link>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
