import { notFound } from "next/navigation";
import Link from "next/link";
import type { Metadata, Route } from "next";
import { Search, X } from "lucide-react";
import { ProductCard } from "@/components/store/product-card";
import { CatalogFilterForm } from "@/features/catalog/catalog-filter-form";
import {
  catalogCollections,
  filterCatalog,
  hasCatalogFilters,
  parseCatalogFilters,
  type CatalogSearchParams,
} from "@/features/catalog/filters";
import { catalog } from "@/lib/catalog";
import { isLocale, type Locale } from "@/lib/i18n";
import { PaginationNav } from "@/components/ui/pagination-nav";
import { paginateItems, parsePage } from "@/lib/pagination";

const PRODUCTS_PER_PAGE = 12;

const headings = {
  en: {
    all: "All scrubs & lab coats",
    new: "New in",
    women: "Female scrubs",
    men: "Male scrubs",
    kids: "Kids",
    unisex: "Unisex",
    accessories: "Accessories",
    collection: "SCRUB VIBE COLLECTION",
    piece: "item",
    pieces: "items",
    empty: "No scrubs match your selection",
    emptyBody:
      "Try resetting your filters, expanding your price range, or searching for a different clinical term.",
    clear: "Clear all filters",
    categories: {
      all: "All",
      new: "New in",
      women: "Female scrubs",
      men: "Male scrubs",
      labCoat: "Lab coats",
      sale: "Sale",
    },
  },
  ar: {
    all: "جميع السكراب والأردية الطبية",
    new: "وصل حديثاً",
    women: "سكراب حريمي",
    men: "سكراب رجالي",
    kids: "أطفال",
    unisex: "للجميع",
    accessories: "إكسسوارات",
    collection: "تشكيلة سكراب فايب",
    piece: "قطعة",
    pieces: "قطع",
    empty: "لم نجد قطعاً مطابقة لاختيارك",
    emptyBody:
      "جرّب إزالة أحد الفلاتر أو توسيع نطاق السعر أو البحث بكلمات مختلفة.",
    clear: "مسح جميع الفلاتر",
    categories: {
      all: "الكل",
      new: "وصل حديثاً",
      women: "سكراب حريمي",
      men: "سكراب رجالي",
      labCoat: "بالطو طبي",
      sale: "العروض",
    },
  },
} as const;

function headingFor(
  t: (typeof headings)[Locale],
  category: string | undefined,
): string {
  const heading = t[(category ?? "all") as "all"];
  return typeof heading === "string" ? heading : t.all;
}

export async function generateMetadata({params}: {params:Promise<{locale:string}>}):Promise<Metadata> {
  const {locale}=await params;
  if(!isLocale(locale)) return {};
  return { title: locale==='ar'?'تسوق سكراب فايب':'Shop Scrub Vibe', description:locale==='ar'?'اختر السكراب حسب اللون والمقاس والتوفر.':'Explore scrubs and lab coats by colour, size and availability.', alternates:{canonical:`/${locale}/shop`,languages:{en:'/en/shop',ar:'/ar/shop'}} };
}

export default async function ShopPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<CatalogSearchParams>;
}) {
  const [{ locale }, query] = await Promise.all([params, searchParams]);
  if (!isLocale(locale)) notFound();
  const ar = locale === "ar";
  const allProducts = await catalog.featured();
  const collections = catalogCollections(allProducts);
  const filters = parseCatalogFilters(query, collections);
  const products = filterCatalog(allProducts, filters, locale);
  const pagedProducts = paginateItems(
    products,
    parsePage(query.page),
    PRODUCTS_PER_PAGE,
  );
  const t = headings[locale];

  const heading = filters.query
    ? ar
      ? `نتائج البحث عن “${filters.query}”`
      : `Results for “${filters.query}”`
    : (collections.get(filters.category ?? "")?.[locale] ??
      headingFor(t, filters.category));

  // Quick navigation pills
  const activeCategory = filters.category;
  const isSale = filters.saleOnly;
  const isLabCoat =
    filters.query?.toLowerCase().includes("lab coat") ||
    filters.query?.toLowerCase().includes("بالطو");

  const categoryPills = [
    {
      label: t.categories.all,
      href: `/${locale}/shop`,
      active: !activeCategory && !isSale && !isLabCoat && !filters.query,
    },
    {
      label: t.categories.women,
      href: `/${locale}/shop?category=women`,
      active: activeCategory === "women",
    },
    {
      label: t.categories.men,
      href: `/${locale}/shop?category=men`,
      active: activeCategory === "men",
    },
    {
      label: t.categories.new,
      href: `/${locale}/shop?category=new`,
      active: activeCategory === "new",
    },
    {
      label: t.categories.labCoat,
      href: `/${locale}/shop?q=lab+coat`,
      active: isLabCoat,
    },
    {
      label: t.categories.sale,
      href: `/${locale}/shop?sale=1`,
      active: Boolean(isSale),
    },
  ];

  // One-tap removal of whatever is narrowing the list.
  const chips = [
    ...(filters.query ? [{ key: "q", label: `“${filters.query}”` }] : []),
    ...filters.sizes.map((size) => ({ key: "size", value: size, label: size })),
    ...filters.colors.map((code) => ({
      key: "color",
      value: code,
      label:
        allProducts.flatMap((product) => product.colors).find((colour) => colour.code === code)?.name[locale] ?? code,
    })),
    ...(filters.price ? [{ key: "price", label: ar ? "نطاق السعر" : "Price range" }] : []),
    ...(filters.inStockOnly ? [{ key: "stock", label: ar ? "المتوفر فقط" : "In stock" }] : []),
  ] as { key: string; value?: string; label: string }[];
  const without = (key: string, value?: string) => {
    const next = new URLSearchParams();
    for (const [name, raw] of Object.entries(query)) {
      if (name === "page" || raw === undefined) continue;
      for (const item of Array.isArray(raw) ? raw : [raw]) {
        if (name === key && (value === undefined || item === value)) continue;
        if (item) next.append(name, item);
      }
    }
    const qs = next.toString();
    return `/${locale}/shop${qs ? `?${qs}` : ""}` as Route;
  };

  const pagination = {
    locale,
    pathname: `/${locale}/shop`,
    searchParams: query,
    currentPage: pagedProducts.pagination.currentPage,
    totalItems: products.length,
    pageSize: PRODUCTS_PER_PAGE,
    anchor: "catalog-grid",
    itemLabel: { en: "items", ar: "قطعة" },
  };

  return (
    <main className="mx-auto max-w-[1440px] px-4 pb-10 pt-4 sm:px-6 md:pt-8 lg:px-8">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h1 className="font-serif text-2xl md:text-4xl">{heading}</h1>
        <p className="text-sm text-[var(--text-muted)]" role="status">
          {products.length} {products.length === 1 ? t.piece : t.pieces}
        </p>
      </div>

      <CatalogFilterForm
        key={JSON.stringify(filters)}
        locale={locale}
        filters={filters}
        products={allProducts}
      />

      {/* Categories stay on one swipeable line. */}
      <nav aria-label={ar ? "الأقسام" : "Categories"} className="no-scrollbar -mx-4 mt-3 flex gap-2 overflow-x-auto px-4 py-1 sm:-mx-6 sm:px-6 lg:mx-0 lg:px-0">
        {categoryPills.map((pill) => (
          <Link
            key={pill.label}
            href={pill.href as Route}
            aria-current={pill.active ? "page" : undefined}
            className={`inline-flex min-h-11 shrink-0 items-center rounded-full px-4 text-sm font-semibold transition-colors ${
              pill.active
                ? "bg-[var(--brand-950)] text-white"
                : "border border-[var(--border-subtle)] bg-white hover:border-[var(--brand-700)]"
            }`}
          >
            {pill.label}
          </Link>
        ))}
      </nav>

      {chips.length > 0 && (
        <ul aria-label={ar ? "الفلاتر المفعلة" : "Active filters"} className="mt-2 flex flex-wrap gap-2">
          {chips.map((chip) => (
            <li key={`${chip.key}-${chip.value ?? ""}`}>
              <Link
                href={without(chip.key, chip.value)}
                aria-label={`${ar ? "إزالة" : "Remove"} ${chip.label}`}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-[var(--brand-100)] px-3.5 text-sm font-semibold text-[var(--brand-950)]"
              >
                <bdi>{chip.label}</bdi>
                <X size={15} aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      )}

      {products.length > 0 ? (
        <>
          <div
            id="catalog-grid"
            className="grid scroll-mt-20 grid-cols-2 gap-x-3 gap-y-8 py-5 sm:gap-x-5 md:grid-cols-3 lg:grid-cols-4"
          >
            {pagedProducts.items.map((product, index) => (
              <ProductCard key={product.id} product={product} locale={locale} priority={index < 2} />
            ))}
          </div>
          <PaginationNav {...pagination} hideWhenSinglePage />
        </>
      ) : (
        <section className="my-8 rounded-2xl border border-[var(--border-subtle)] bg-white px-6 py-14 text-center">
          <div className="mx-auto grid size-14 place-items-center rounded-full bg-[var(--brand-surface)] text-[var(--brand-950)]">
            <Search size={26} strokeWidth={1.6} aria-hidden="true" />
          </div>
          <h2 className="mt-4 font-serif text-2xl">{t.empty}</h2>
          <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-[var(--text-muted)]">{t.emptyBody}</p>
          {hasCatalogFilters(filters) && (
            <Link
              href={`/${locale}/shop`}
              className="mt-6 inline-flex min-h-12 items-center justify-center rounded-full bg-[var(--brand-950)] px-8 text-base font-bold text-white hover:bg-[var(--brand-700)]"
            >
              {t.clear}
            </Link>
          )}
        </section>
      )}
    </main>
  );
}
