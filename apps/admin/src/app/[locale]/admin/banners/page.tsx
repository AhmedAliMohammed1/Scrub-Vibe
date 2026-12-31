import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isLocale } from "@/lib/i18n";
import { requireRoles } from "@/server/auth/roles";
import { AdminBannersManager } from "@/features/cms/admin-banners-manager";
import { getAllBanners } from "@/features/cms/admin-repository";
import { HeroImageCard } from "@/features/cms/hero-image-card";
import { getBannerStatus } from "@/features/cms/types";

export const metadata: Metadata = {
  title: "Storefront Banners & Merchandising | Scrub Vibe Admin",
  robots: { index: false, follow: false },
};

export default async function AdminBannersPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const { supabase } = await requireRoles(["admin", "super_admin"]);

  const banners = await getAllBanners(supabase);
  const ar = locale === "ar";
  const heroes = banners.filter((banner) => banner.type === "hero").sort((a, b) => a.position - b.position);
  const hero = heroes.find((banner) => getBannerStatus(banner) === "live") ?? heroes[0] ?? null;

  return (
    <main className="min-w-0">
      {/* Admin Header */}
      <section className="border-b border-[var(--border-subtle)] bg-white">
        <div className="mx-auto max-w-[1600px] px-5 py-4 md:px-8 md:py-5">
          <div className="flex flex-wrap items-end justify-between gap-6">
            <div>
              <p className="eyebrow text-[#0e7468]">
                SCRUB VIBE · MERCHANDISING CMS
              </p>
              <h1 className="mt-1 font-serif text-2xl md:text-3xl">
                {ar ? "إدارة البانرات والعروض" : "Banners & merchandising"}
              </h1>
              <p className="mt-1 max-w-2xl text-sm leading-6 text-[var(--text-muted)]">
                {ar
                  ? "تحكم في شريط الإعلانات، وبانرات الواجهة الرئيسية، والأقسام الترويجية مع إمكانية الجدولة واختيار الألوان والصور دون الحاجة لتحديث الكود."
                  : "Manage announcement tickers, hero carousels, and editorial promo sections with custom colors, images, and scheduling without code redeployments."}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Main CMS Workspace */}
      <div className="mx-auto max-w-[1600px] px-4 py-5 md:px-8">
        <div className="mb-8">
          <HeroImageCard locale={locale} banner={hero} />
        </div>
        <AdminBannersManager initialBanners={banners} locale={locale} />
      </div>
    </main>
  );
}
