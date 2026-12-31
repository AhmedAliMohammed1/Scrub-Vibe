import type { Metadata, Route } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CheckCircle2, Plus, Search } from "lucide-react";
import {
  ProductRow,
  catalogueMetrics,
  productSelect,
  type AdminProduct,
} from "@/features/admin/product-list";
import { PaginationNav } from "@/components/ui/pagination-nav";
import { paginateItems, parsePage } from "@/lib/pagination";
import { PageHeader } from "@/components/admin/ui";
import { isLocale } from "@/lib/i18n";
import { requireRoles } from "@/server/auth/roles";

export const metadata: Metadata = {
  title: "Products | Scrub Vibe admin",
  robots: { index: false, follow: false },
};

const PRODUCTS_PER_PAGE = 10;
const statuses = ["active", "draft", "scheduled", "archived"] as const;

export default async function AdminProductsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ q?: string; status?: string; productPage?: string; deleted?: string }>;
}) {
  const [{ locale }, query] = await Promise.all([params, searchParams]);
  if (!isLocale(locale)) notFound();
  const { supabase } = await requireRoles(["product_manager", "admin", "super_admin"]);
  const ar = locale === "ar";

  const [result, shop] = await Promise.all([
    supabase.from("products").select(productSelect).order("updated_at", { ascending: false }),
    supabase.from("shop_settings").select("made_to_order").maybeSingle(),
  ]);
  const madeToOrder = shop.data?.made_to_order ?? false;
  if (result.error) throw new Error("The admin catalogue could not be loaded.");

  const products = result.data as unknown as AdminProduct[];
  const search = (query.q ?? "").trim().slice(0, 80).toLowerCase();
  const status = statuses.find((value) => value === query.status);
  const lowOnly = query.status === "low" && !madeToOrder;
  const isLow = (product: AdminProduct) => catalogueMetrics([product]).lowStockVariants > 0;
  const matches = products.filter(
    (product) =>
      (!status || product.status === status) &&
      (!lowOnly || isLow(product)) &&
      (!search ||
        [product.slug, ...product.product_translations.map((item) => item.title), ...product.product_variants.map((item) => item.sku)]
          .some((value) => value.toLowerCase().includes(search))),
  ).sort((a, b) => Number(a.status === "archived") - Number(b.status === "archived"));
  const paged = paginateItems(matches, parsePage(query.productPage), PRODUCTS_PER_PAGE);

  const statusLabels = {
    active: ar ? "في المتجر" : "In the shop",
    draft: ar ? "مخفي" : "Hidden",
    scheduled: ar ? "مجدول" : "Scheduled",
    archived: ar ? "مؤرشف" : "Archived",
  };
  const filterHref = (value?: string) => {
    const next = new URLSearchParams();
    if (search) next.set("q", search);
    if (value) next.set("status", value);
    const qs = next.toString();
    return `/${locale}/admin/products${qs ? `?${qs}` : ""}` as Route;
  };

  return (
    <main className="mx-auto grid w-full min-w-0 max-w-[1400px] content-start gap-4 px-4 py-5 lg:px-8">
      <PageHeader title={ar ? "المنتجات" : "Products"}>
        <Link
          href={`/${locale}/admin/products/new` as Route}
          className="inline-flex min-h-12 items-center gap-2 rounded-full bg-[#073b36] px-6 text-base font-bold text-white hover:bg-[#0e7468]"
        >
          <Plus size={20} aria-hidden="true" />
          {ar ? "أضف منتجاً" : "Add a product"}
        </Link>
      </PageHeader>

      {query.deleted === "1" && (
        <div role="status" className="flex items-center gap-3 rounded-xs border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" aria-hidden="true" />
          <p>
            {ar
              ? "تم حذف المنتج نهائياً بنجاح مع الحفاظ على سجل الطلبات والفواتير السابقة."
              : "Product permanently deleted. Past customer orders and invoice records were safely preserved."}
          </p>
        </div>
      )}

      <form action={`/${locale}/admin/products`} className="flex h-12 items-center rounded-full border border-[var(--border-control)] bg-white ps-4 focus-within:ring-2 focus-within:ring-[#0e7468]/30">
        <Search size={18} className="shrink-0 text-neutral-500" aria-hidden="true" />
        <input
          name="q"
          type="search"
          defaultValue={search}
          maxLength={80}
          aria-label={ar ? "ابحث في المنتجات" : "Search products"}
          placeholder={ar ? "اكتب اسم المنتج" : "Type a product name"}
          className="h-full min-w-0 flex-1 bg-transparent px-3 text-base outline-none md:text-sm"
        />
        {(status || lowOnly) && <input type="hidden" name="status" value={status ?? "low"} />}
        <button type="submit" className="me-1 min-h-10 rounded-full bg-[#073b36] px-5 text-sm font-bold text-white">
          {ar ? "بحث" : "Search"}
        </button>
      </form>

      <nav aria-label={ar ? "حالة المنتج" : "Product status"} className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 lg:mx-0 lg:px-0">
        {([undefined, ...statuses, ...(madeToOrder ? [] : (["low"] as const))] as const)
          .filter((value) => value !== "scheduled" || products.some((item) => item.status === "scheduled"))
          .map((value) => {
            const active = value === "low" ? lowOnly : !lowOnly && status === value;
            const count = value === "low" ? products.filter(isLow).length : value ? products.filter((item) => item.status === value).length : products.length;
            return (
              <Link
                key={value ?? "all"}
                href={filterHref(value)}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-11 shrink-0 items-center gap-2 rounded-full px-4 text-sm font-semibold ${active ? "bg-[#073b36] text-white" : "border border-[var(--border-subtle)] bg-white"}`}
              >
                {value === "low" ? (ar ? "قاربت على النفاد" : "Running out") : value ? statusLabels[value] : ar ? "الكل" : "All"}
                <span className="opacity-70">{count}</span>
              </Link>
            );
          })}
      </nav>

      <div id="products-list" className="min-w-0 scroll-mt-32 overflow-hidden rounded-xs border border-[var(--border-subtle)] bg-white">
        <div className="max-w-full overflow-x-auto" role="region" aria-label={ar ? "جدول المنتجات" : "Products table"} tabIndex={0}>
          <table className="w-full text-start text-sm max-md:block">
            <thead className="bg-[var(--brand-surface)] text-xs text-[var(--text-muted)] max-md:hidden">
              <tr>
                {(ar
                  ? ["المنتج", "السعر", "المخزون", "ماذا تريد؟"]
                  : ["Product", "Price", "Stock", "What do you want to do?"]
                ).map((heading) => (
                  <th key={heading} scope="col" className="px-4 py-3 text-start font-bold">
                    {heading}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-black/10 max-md:block">
              {paged.items.map((product) => (
                <ProductRow key={product.id} product={product} locale={locale} madeToOrder={madeToOrder} />
              ))}
            </tbody>
          </table>
        </div>
        {!matches.length && (
          <p className="p-10 text-center text-sm text-neutral-600">
            {products.length
              ? ar ? "لا توجد منتجات مطابقة." : "No products match your search."
              : ar ? "لا توجد منتجات بعد." : "No products yet."}
          </p>
        )}
      </div>
      <PaginationNav
        locale={locale}
        pathname={`/${locale}/admin/products`}
        searchParams={{ ...(search && { q: search }), ...(status && { status }), ...(lowOnly && { status: "low" }) }}
        currentPage={paged.pagination.currentPage}
        totalItems={paged.pagination.totalItems}
        pageSize={PRODUCTS_PER_PAGE}
        pageParam="productPage"
        anchor="products-list"
        itemLabel={{ en: "products", ar: "منتج" }}
        hideWhenSinglePage
      />
    </main>
  );
}
