import { PageHeader } from "@/components/admin/ui";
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
      <div className="mx-auto max-w-5xl px-4 pt-5 md:px-8">
        <PageHeader
          title={ar ? "الأقسام" : "Categories"}
          hint={ar ? "المجموعات التي يتصفح بها العملاء المتجر." : "The groups customers browse the shop by."}
        />
      </div>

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
