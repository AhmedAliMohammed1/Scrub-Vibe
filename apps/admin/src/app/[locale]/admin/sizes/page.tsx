import { PageHeader } from "@/components/admin/ui";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isLocale, type Locale } from "@/lib/i18n";
import { requireRoles } from "@/server/auth/roles";
import { getAdminSizeChartOverview } from "@/features/catalog/admin-size-repository";
import { AdminSizeEditor } from "@/features/catalog/admin-size-editor";

export const metadata: Metadata = {
  title: "Size Guide & Measurements | Scrub Vibe Admin",
  robots: { index: false, follow: false },
};

export default async function AdminSizesPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ tab?: string; error?: string; success?: string }>;
}) {
  const [{ locale }, query] = await Promise.all([params, searchParams]);
  if (!isLocale(locale)) notFound();
  await requireRoles(["admin", "super_admin"]);

  const overview = await getAdminSizeChartOverview();
  const ar = locale === "ar";

  return (
    <main className="min-w-0">
      <div className="mx-auto max-w-5xl px-4 pt-5 md:px-8">
        <PageHeader title={ar ? "جدول المقاسات" : "Size guide"} hint={ar ? "اضغط على المقاس لتغيير قياساته (بالسنتيمتر)." : "Tap a size to change its measurements (in cm)."} />
      </div>

      <div className="mx-auto max-w-5xl px-4 py-5 md:px-8">
        {query.error && (
          <aside className="mb-6 border border-rose-300 bg-rose-50 p-4 text-xs font-semibold text-rose-900">
            ⚠️ {query.error}
          </aside>
        )}
        {query.success && (
          <aside className="mb-6 border border-emerald-300 bg-emerald-50 p-4 text-xs font-semibold text-emerald-900">
            ✓ {query.success}
          </aside>
        )}

        <AdminSizeEditor
          overview={overview}
          locale={locale as Locale}
          activeTab={query.tab}
        />
      </div>
    </main>
  );
}
