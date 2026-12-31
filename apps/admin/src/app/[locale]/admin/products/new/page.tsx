import type { Metadata, Route } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { ProductForm } from "@/features/admin/product-form";
import { isLocale } from "@/lib/i18n";
import { requireRoles } from "@/server/auth/roles";

export const metadata: Metadata = {
  title: "New product | Scrub Vibe admin",
  robots: { index: false, follow: false },
};

export default async function NewProductPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const { supabase } = await requireRoles(["product_manager", "admin", "super_admin"]);
  const ar = locale === "ar";
  const result = await supabase
    .from("categories")
    .select("id, slug, category_translations(locale, name)")
    .order("position");
  if (result.error) throw new Error("The categories could not be loaded.");
  const categories = result.data.map((category) => ({
    id: category.id,
    slug: category.slug,
    name:
      category.category_translations.find((item) => item.locale === locale)?.name ??
      category.category_translations.find((item) => item.locale === "en")?.name ??
      category.slug,
  }));

  return (
    <main className="mx-auto w-full min-w-0 max-w-[1100px] px-4 py-5 lg:px-8">
      <Link href={`/${locale}/admin/products` as Route} className="mb-3 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-[#0e7468]">
        <ArrowLeft size={17} className="rtl:rotate-180" aria-hidden="true" />
        {ar ? "كل المنتجات" : "All products"}
      </Link>
      <ProductForm locale={locale} categories={categories} />
    </main>
  );
}
