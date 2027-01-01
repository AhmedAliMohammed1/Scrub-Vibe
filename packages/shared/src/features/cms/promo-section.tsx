import type { Locale } from "@/lib/i18n";
import { QUALITY_DEFAULTS, QUALITY_PHOTO } from "./quality";
import { QualityBlock } from "./quality-block";
import {
  getBannerBody,
  getBannerCtaText,
  getBannerImageUrl,
  getBannerSecondaryCtaText,
  getBannerSubtitle,
  getBannerTitle,
  type CmsBanner,
} from "./types";

/** The story blocks under the products: staff's promo banners, or the quality and warranty one. */
export function PromoSection({ banners, locale }: { banners: CmsBanner[]; locale: Locale }) {
  if (banners.length === 0) {
    const ar = locale === "ar";
    const d = QUALITY_DEFAULTS;
    return (
      <QualityBlock
        id="quality"
        locale={locale}
        eyebrow={ar ? d.subtitleAr : d.subtitleEn}
        title={ar ? d.titleAr : d.titleEn}
        body={ar ? d.bodyAr : d.bodyEn}
        primary={{ text: ar ? d.ctaTextAr : d.ctaTextEn, url: d.ctaUrl }}
        secondary={{ text: ar ? d.secondaryCtaTextAr : d.secondaryCtaTextEn, url: d.secondaryCtaUrl }}
        imageSrc={QUALITY_PHOTO}
        bgColor={d.bgColor}
        textColor={d.textColor}
      />
    );
  }

  return (
    <>
      {banners.map((banner, index) => {
        const phoneSrc = getBannerImageUrl(banner.mobileImagePath);
        return (
          <QualityBlock
            key={banner.id}
            // The header's "quality" link lands on the first block.
            id={index === 0 ? "quality" : `promo-${banner.id}`}
            locale={locale}
            eyebrow={getBannerSubtitle(banner, locale)}
            title={getBannerTitle(banner, locale)}
            body={getBannerBody(banner, locale)}
            primary={{ text: getBannerCtaText(banner, locale), url: banner.ctaUrl }}
            secondary={{ text: getBannerSecondaryCtaText(banner, locale), url: banner.secondaryCtaUrl }}
            imageSrc={getBannerImageUrl(banner.imagePath) ?? phoneSrc ?? QUALITY_PHOTO}
            phoneSrc={phoneSrc}
            bgColor={banner.bgColor}
            textColor={banner.textColor}
            imageLast={index % 2 === 1}
          />
        );
      })}
    </>
  );
}
