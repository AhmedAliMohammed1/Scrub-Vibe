import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowUpRight,
  BadgeCheck,
  Headphones,
  PackageCheck,
  ShieldCheck,
  Timer,
  Truck,
} from "lucide-react";
import { notFound } from "next/navigation";
import { ProductCard } from "@/components/store/product-card";
import { Newsletter } from "@/components/store/newsletter";
import { HeroCarousel } from "@/features/cms/hero-carousel";
import { PromoSection } from "@/features/cms/promo-section";
import { getActiveBanners } from "@/features/cms/repository";
import { getBannerImageUrl, type CmsBanner } from "@/features/cms/types";
import { CATEGORY_FOLDER, categoryPhotos } from "@/features/cms/category-photos";
import { orderByBestSellers } from "@/features/catalog/best-sellers";
import { catalog } from "@/lib/catalog";
import { copy, isLocale } from "@/lib/i18n";
import { formatMoney } from "@/lib/money";
import { hasSupabaseEnvironment } from "@/lib/supabase/config";
import { createPublicClient } from "@/lib/supabase/public";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  return {
    alternates: {
      canonical: `/${locale}`,
      languages: { en: "/en", ar: "/ar" },
    },
  };
}

export default async function HomePage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = copy[locale];
  const ar = locale === "ar";

  const [products, banners, salesRanks, sectionPhotos] = await Promise.all([
    catalog.featured(),
    loadCmsBanners(),
    catalog.salesRanks(),
    loadCategoryPhotos(),
  ]);
  // The grid leads with what sells; the first three of those wear the badge.
  const shelf = orderByBestSellers(products, salesRanks).slice(0, 8);
  const bestSellers = new Set(
    shelf.filter((item) => salesRanks.has(item.id)).slice(0, 3).map((item) => item.id),
  );

  const heroBanners = banners.heroes;
  const promoBanners = banners.promos;
  // The hero and quality block show what is actually on sale today.
  const heroProducts = products.slice(0, 2);
  const qualityImage = (products[2] ?? products[0])?.image;
  // Never send shoppers to an empty category.
  const audiences = (
    [
      ["women", ar ? "سكراب حريمي" : "Female scrubs"],
      ["men", ar ? "سكراب رجالي" : "Male scrubs"],
      ["unisex", ar ? "للجميع" : "Unisex"],
    ] as const
  )
    .map(([category, label]) => ({
      category,
      label,
      product: products.filter((item) => item.category === category).at(-1),
      photo: sectionPhotos[category],
    }))
    .filter((item) => item.product);

  const primaryButton =
    "inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-[var(--brand-950)] px-5 sm:px-7 text-base font-bold text-white transition-colors hover:bg-[var(--brand-700)]";
  const secondaryButton =
    "inline-flex min-h-12 items-center justify-center rounded-full border border-[var(--brand-950)] px-5 sm:px-7 text-base font-bold text-[var(--brand-950)] transition-colors hover:bg-white";

  return (
    <main>
      {heroBanners.length > 0 ? (
        <HeroCarousel banners={heroBanners} locale={locale} />
      ) : (
        <section className="mx-auto max-w-[1440px] px-3 pt-3 sm:px-6 lg:px-8 lg:pt-4">
          <div className="hero-wash grid gap-6 rounded-3xl p-5 sm:p-8 md:grid-cols-2 md:items-center md:gap-10 md:p-12">
            <div className="max-w-xl">
              <p className="eyebrow text-[var(--brand-700)]">{ar ? "ملابس طبية · صناعة مصرية" : "Medical clothing · Made in Egypt"}</p>
              <h1 className="hero-title mt-3 text-[var(--brand-950)]">{t.title}</h1>
              <p className="mt-3 text-base leading-relaxed text-[var(--text-muted)] md:text-lg">{t.heroBody}</p>
              <div className="mt-5 flex flex-wrap gap-3">
                <Link href={`/${locale}/shop`} className={primaryButton}>
                  {ar ? "تسوق السكراب" : "Shop scrubs"}
                  <ArrowUpRight size={18} className="rtl:-scale-x-100" aria-hidden="true" />
                </Link>
                <Link href={`/${locale}/help/sizing`} className={secondaryButton}>
                  {ar ? "اعرف مقاسك" : "Find your size"}
                </Link>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3 md:gap-4">
              {heroProducts.length > 0 ? (
                heroProducts.map((product, index) => (
                  <Link
                    key={product.id}
                    href={`/${locale}/products/${product.slug}`}
                    className={`relative aspect-[4/5] overflow-hidden rounded-2xl bg-[#ebe9e4] ${heroProducts.length === 1 ? "col-span-2" : ""}`}
                  >
                    <Image
                      src={product.image.src}
                      alt={product.image.alt[locale]}
                      fill
                      preload={index === 0}
                      fetchPriority={index === 0 ? "high" : "auto"}
                      loading="eager"
                      sizes="(min-width: 1440px) 340px, (min-width: 768px) 25vw, 50vw"
                      className="object-cover"
                    />
                    <span className="absolute inset-x-2 bottom-2 truncate rounded-full bg-white/95 px-3 py-1.5 text-center text-xs font-bold text-[var(--brand-950)]">
                      {formatMoney(product.price, locale)}
                    </span>
                  </Link>
                ))
              ) : (
                <div className="relative col-span-2 aspect-[4/3] overflow-hidden rounded-2xl">
                  <Image
                    src="/images/scrub-vibe/female-collection.webp"
                    alt={ar ? "فريق طبي يرتدي سكراب فايب" : "Medical professionals wearing Scrub Vibe sets"}
                    fill
                    preload
                    sizes="(min-width: 768px) 50vw, 100vw"
                    className="object-cover"
                  />
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Why buy here, in one glance */}
      <section className="mx-auto max-w-[1440px] px-3 pt-3 sm:px-6 lg:px-8">
        <ul className="grid grid-cols-2 gap-x-3 gap-y-4 rounded-3xl bg-white p-4 shadow-[var(--shadow-card)] md:grid-cols-3 md:p-6">
          {(ar
            ? [
                [Truck, "توصيل لكل مصر", "جميع المحافظات الـ ٢٧"],
                [Timer, "شحن سريع", "خلال ٣ أيام"],
                [BadgeCheck, "ضمان على الخامة", "ضد الوبرة وعيوب الصناعة"],
                [PackageCheck, "استبدال واسترجاع", "خلال ١٤ يوماً"],
                [ShieldCheck, "دفع آمن", "فودافون كاش وإنستاباي"],
                [Headphones, "دعم يومي", "فريقنا جاهز للمساعدة"],
              ]
            : [
                [Truck, "Egypt-wide delivery", "All 27 governorates"],
                [Timer, "Fast shipping", "Within 3 days"],
                [BadgeCheck, "Fabric warranty", "Against pilling and defects"],
                [PackageCheck, "Easy returns", "Within 14 days"],
                [ShieldCheck, "Safe payment", "Vodafone Cash & InstaPay"],
                [Headphones, "Daily support", "We are here to help"],
              ]
          ).map(([Icon, title, body]) => {
            const C = Icon as typeof Truck;
            return (
              <li key={String(title)} className="flex items-center gap-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-full bg-[var(--brand-surface)] text-[var(--brand-950)]">
                  <C size={20} strokeWidth={1.7} aria-hidden="true" />
                </span>
                <span className="min-w-0">
                  <strong className="block text-sm font-bold leading-snug">{title as string}</strong>
                  <span className="block text-xs text-[var(--text-muted)]">{body as string}</span>
                </span>
              </li>
            );
          })}
        </ul>
      </section>

      {audiences.length > 1 && (
        <section className="reveal mx-auto max-w-[1440px] px-3 pt-10 sm:px-6 md:pt-16 lg:px-8">
          <h2 className="px-1 font-serif text-2xl md:text-4xl">{ar ? "تسوق حسب القسم" : "Shop by category"}</h2>
          <nav aria-label={ar ? "الأقسام" : "Categories"} className="mt-4 grid grid-cols-2 gap-3 md:mt-6 md:grid-cols-4 md:gap-4">
            {audiences.map(({ category, label, product, photo }, index) => (
              <Link
                key={category}
                href={`/${locale}/shop?category=${category}`}
                className={`group relative isolate flex items-end overflow-hidden rounded-3xl bg-[#ebe9e4] p-3 md:aspect-auto md:h-[420px] md:p-5 ${audiences.length === 2 ? "aspect-[3/4] md:col-span-2" : index === 0 ? "col-span-2 aspect-[4/3] md:col-span-2" : "aspect-[3/4]"}`}
              >
                <Image
                  src={getBannerImageUrl(photo?.path ?? null) ?? product!.image.src}
                  // The part of an uploaded photo that staff chose to show.
                  style={photo && { objectPosition: `${photo.x}% ${photo.y}%` }}
                  alt=""
                  fill
                  sizes={index === 0 ? "(min-width: 768px) 50vw, 100vw" : "(min-width: 768px) 25vw, 50vw"}
                  className="-z-10 object-cover object-top transition-transform duration-500 group-hover:scale-[1.04]"
                />
                <span className="flex min-h-11 items-center gap-2 rounded-full bg-white/85 px-3 text-sm font-bold md:px-4 text-[var(--brand-950)] backdrop-blur-md">
                  {label}
                  <ArrowUpRight size={16} className="hidden sm:block rtl:-scale-x-100" aria-hidden="true" />
                </span>
              </Link>
            ))}
          </nav>
        </section>
      )}

      <section className="reveal mx-auto max-w-[1440px] px-4 py-10 sm:px-6 md:py-16 lg:px-8">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="font-serif text-2xl md:text-4xl">{bestSellers.size > 0 ? t.bestSellers : t.arrivals}</h2>
            <p className="mt-1 text-sm text-[var(--text-muted)] md:text-base">{bestSellers.size > 0 ? t.bestSellersBody : t.arrivalsBody}</p>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-x-3 gap-y-8 sm:gap-x-5 lg:grid-cols-4">
          {shelf.map((product) => (
            <ProductCard key={product.id} product={product} locale={locale} bestSeller={bestSellers.has(product.id)} />
          ))}
        </div>
        <div className="mt-8 text-center">
          <Link href={`/${locale}/shop`} className={secondaryButton}>
            {t.viewAll}
          </Link>
        </div>
      </section>

      {promoBanners.length > 0 ? (
        <PromoSection banners={promoBanners} locale={locale} />
      ) : (
        <section id="quality" className="reveal mx-auto max-w-[1440px] px-3 pb-10 sm:px-6 md:pb-16 lg:px-8">
          <div className="grid gap-6 rounded-3xl bg-[var(--brand-100)] p-5 sm:p-8 md:grid-cols-2 md:items-center md:gap-12 md:p-12">
            {qualityImage && (
              <div className="relative mx-auto aspect-[4/5] w-full max-w-sm overflow-hidden rounded-2xl bg-white">
                <Image src={qualityImage.src} alt={qualityImage.alt[locale]} fill sizes="(min-width: 768px) 384px, 100vw" className="object-cover" />
              </div>
            )}
            <div className="max-w-lg">
              <p className="eyebrow text-[var(--brand-700)]">{t.curated}</p>
              <h2 className="mt-2 font-serif text-3xl md:text-4xl">
                {ar ? "صُنع للراحة. مصمم ليدوم." : "Made for comfort. Built to last."}
              </h2>
              <p className="mt-4 text-base leading-relaxed text-[var(--text-strong)]">
                {ar
                  ? "نصنع السكراب في مصنعنا بخامات عالية الجودة، وقصات مضبوطة، وجيوب عملية مصممة خصيصاً للتعامل مع ضغط الشيفتات وساعات العمل الطويلة."
                  : "Manufactured in our own factory with premium breathable fabric, precision tailoring, and practical pockets engineered to endure your longest shifts."}
              </p>
              <Link href={`/${locale}/shop`} className={`mt-6 ${primaryButton}`}>
                {t.viewAll}
              </Link>
            </div>
          </div>
        </section>
      )}

      <Newsletter locale={locale} />
    </main>
  );
}

/** The photos staff gave the category boxes; a box without one shows a product picture. */
async function loadCategoryPhotos() {
  if (!hasSupabaseEnvironment()) return {};
  try {
    const { data } = await createPublicClient().storage.from("banners").list(CATEGORY_FOLDER, { limit: 100 });
    return categoryPhotos((data ?? []).map((file) => file.name));
  } catch {
    return {};
  }
}

async function loadCmsBanners(): Promise<{
  heroes: CmsBanner[];
  promos: CmsBanner[];
}> {
  if (!hasSupabaseEnvironment()) return { heroes: [], promos: [] };
  try {
    const supabase = createPublicClient();
    const [heroes, promos] = await Promise.all([
      getActiveBanners(supabase, "hero"),
      getActiveBanners(supabase, "promo"),
    ]);
    return { heroes, promos };
  } catch {
    return { heroes: [], promos: [] };
  }
}
