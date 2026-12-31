import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isLocale } from "@/lib/i18n";
import { requireRoles } from "@/server/auth/roles";
import { getAllCategoriesWithCounts } from "@/features/categories/repository";
import { AdminCategoriesManager } from "@/features/categories/admin-categories-manager";

export const metadata: Metadata = {
  title: "Categories Management | Scrub Vibe Admin",
  robots: { index: false, follow: false },
};

export default async function AdminCategoriesPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const { supabase } = await requireRoles([
    "product_manager",
    "admin",
    "super_admin",
  ]);

  const categories = await getAllCategoriesWithCounts(supabase);
  const ar = locale === "ar";

  return (
    <main className="min-w-0">
      {/* Admin Header */}
      <section className="border-b border-[var(--border-subtle)] bg-white">
        <div className="mx-auto max-w-[1600px] px-5 py-4 md:px-8 md:py-5">
          <div className="flex flex-wrap items-end justify-between gap-6">
            <div>
              <p className="eyebrow text-[#0e7468]">
                SCRUB VIBE · CATALOG TAXONOMY
              </p>
              <h1 className="mt-1 font-serif text-2xl md:text-3xl">
                {ar ? "إدارة الأقسام والتصنيفات" : "Category Management"}
              </h1>
              <p className="mt-1 max-w-2xl text-sm leading-6 text-[var(--text-muted)]">
                {ar
                  ? "أنشئ وخصص أقسام المتجر الطبية، وتحكم في معرفاتها وترتيب ظهورها وحالة تفعيلها في واجهة المتجر واستمارات المنتجات."
                  : "Create and customize medical scrub catalog categories, configure bilingual naming, URL slugs, display ordering, and visibility across storefront and product editors."}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Main Content Shell */}
      <div className="mx-auto max-w-[1600px] px-4 py-5 md:px-8">
        <AdminCategoriesManager
          initialCategories={categories}
          locale={locale}
        />
      </div>
    </main>
  );
}
