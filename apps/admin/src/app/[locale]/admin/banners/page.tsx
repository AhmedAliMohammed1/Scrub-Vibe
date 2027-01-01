import { Fold, PageHeader } from "@/components/admin/ui";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isLocale } from "@/lib/i18n";
import { requireRoles } from "@/server/auth/roles";
import { AdminBannersManager } from "@/features/cms/admin-banners-manager";
import { getAllBanners, listCategoryFiles } from "@/features/cms/admin-repository";
import { categoryPhotos } from "@/features/cms/category-photos";
import { CategoryPhotosCard } from "@/features/cms/category-photos-card";
import { HeroImageCard } from "@/features/cms/hero-image-card";
import { QualityCard } from "@/features/cms/quality-card";
import { getBannerStatus } from "@/features/cms/types";

export const metadata: Metadata = {
  title: "Shop page | Scrub Vibe Admin",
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

  const [banners, categoryFiles] = await Promise.all([
    getAllBanners(supabase),
    // The rest of the page still works if the photo folder cannot be read.
    listCategoryFiles(supabase).catch(() => []),
  ]);
  const ar = locale === "ar";
  const heroes = banners.filter((banner) => banner.type === "hero").sort((a, b) => a.position - b.position);
  const hero = heroes.find((banner) => getBannerStatus(banner) === "live") ?? heroes[0] ?? null;

  // The home page puts the first live promo banner in the quality block.
  const promos = banners.filter((banner) => banner.type === "promo").sort((a, b) => a.position - b.position);
  const quality = promos.find((banner) => getBannerStatus(banner) === "live") ?? promos[0] ?? null;

  return (
    <main className="min-w-0">
      <div className="mx-auto grid max-w-5xl gap-4 px-4 py-5 md:px-8">
        <PageHeader
          title={ar ? "صفحة المتجر" : "Shop page"}
          hint={ar ? "الصورة والرسائل التي يراها العملاء أولاً." : "The picture and messages customers see first."}
        />
        <HeroImageCard locale={locale} banner={hero} />
        <CategoryPhotosCard locale={locale} photos={categoryPhotos(categoryFiles)} />
        <QualityCard locale={locale} banner={quality} />
        <Fold
          title={ar ? "شريط الإعلان والنافذة المنبثقة وكل البانرات" : "Announcement bar, pop-up and all banners"}
          hint={ar ? "لإضافة إعلان أو عرض أو تعديله أو إيقافه." : "Add, change or switch off a message or offer."}
        >
          <AdminBannersManager initialBanners={banners} locale={locale} />
        </Fold>
      </div>
    </main>
  );
}
