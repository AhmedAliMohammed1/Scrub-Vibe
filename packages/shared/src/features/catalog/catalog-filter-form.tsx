import Form from "next/form";
import Link from "next/link";
import { ArrowRight, Search, SlidersHorizontal, X } from "lucide-react";
import type { Locale } from "../../lib/i18n";
import { catalogCollections, type CatalogFilters } from "./filters";
import type { Product, ProductColour } from "./types";

const content = {
  en: {
    filter: "Filter & sort",
    search: "Search catalog",
    searchPlaceholder: "Search scrub set, lab coat, colour…",
    audience: "Category",
    all: "All scrubs",
    new: "New in",
    women: "Female scrubs",
    men: "Male scrubs",
    kids: "Kids",
    unisex: "Unisex",
    accessories: "Accessories",
    size: "Size",
    color: "Colour",
    price: "Price range",
    anyPrice: "Any price",
    under: "Under 700 EGP",
    middle: "700–900 EGP",
    over: "Over 900 EGP",
    availability: "Availability",
    sale: "Sale items only",
    stock: "In stock only",
    sort: "Sort by",
    featured: "Featured",
    lowHigh: "Price: Low to High",
    highLow: "Price: High to Low",
    name: "Alphabetical",
    apply: "Apply filters",
    reset: "Clear all filters",
  },
  ar: {
    filter: "تصفية وترتيب",
    search: "بحث في التشكيلة",
    searchPlaceholder: "طقم سكراب، بالطو طبي، لون…",
    audience: "الفئة",
    all: "جميع السكراب",
    new: "وصل حديثاً",
    women: "سكراب حريمي",
    men: "سكراب رجالي",
    kids: "أطفال",
    unisex: "للجميع",
    accessories: "إكسسوارات",
    size: "المقاس",
    color: "اللون",
    price: "نطاق السعر",
    anyPrice: "جميع الأسعار",
    under: "أقل من ٧٠٠ ج.م",
    middle: "٧٠٠–٩٠٠ ج.م",
    over: "أكثر من ٩٠٠ ج.م",
    availability: "حالة التوفر",
    sale: "العروض والتخفيضات فقط",
    stock: "المتوفر بالمخزن فقط",
    sort: "الترتيب حسب",
    featured: "المقترحة",
    lowHigh: "السعر: من الأقل للأعلى",
    highLow: "السعر: من الأعلى للأقل",
    name: "الاسم الأبجدي",
    apply: "تطبيق التصفية",
    reset: "إعادة تعيين الفلاتر",
  },
} as const;

const sizeOrder = ["XS", "S", "M", "L", "XL", "2XL", "3XL"];

function uniqueSizes(products: Product[]) {
  return [...new Set(products.flatMap((product) => product.sizes))].toSorted(
    (a, b) => {
      const aIndex = sizeOrder.indexOf(a);
      const bIndex = sizeOrder.indexOf(b);
      return (aIndex === -1 ? 99 : aIndex) - (bIndex === -1 ? 99 : bIndex);
    },
  );
}

function uniqueColors(products: Product[]) {
  return [
    ...new Map(
      products
        .flatMap((product) => product.colors)
        .map((colour) => [colour.code, colour] as const),
    ).values(),
  ].toSorted((a: ProductColour, b: ProductColour) =>
    a.name.en.localeCompare(b.name.en),
  );
}

export function CatalogFilterForm({
  locale,
  filters,
  products,
}: {
  locale: Locale;
  filters: CatalogFilters;
  products: Product[];
}) {
  const t = content[locale];
  const sizes = uniqueSizes(products);
  const colors = uniqueColors(products);
  const builtIn: string[] = [t.new, t.women, t.men, t.unisex];
  const collections = [...catalogCollections(products)].filter(
    ([slug, name]) =>
      slug === filters.category || !builtIn.includes(name[locale]),
  );

  const activeCount =
    filters.sizes.length +
    filters.colors.length +
    Number(filters.saleOnly) +
    Number(filters.inStockOnly) +
    Number(Boolean(filters.category || filters.price));

  return (
    <div id="catalog-search" className="scroll-mt-20">
      <Form action={`/${locale}/shop`} className="flex flex-wrap items-start gap-2">
        {/* Search is always visible; filters open underneath. */}
        <div className="flex h-12 min-w-0 flex-1 items-center rounded-full border border-[var(--border-control)] bg-white ps-4 focus-within:border-[var(--brand-700)] focus-within:ring-2 focus-within:ring-[var(--brand-700)]/25">
          <Search size={18} className="shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
          <input
            name="q"
            type="search"
            defaultValue={filters.query}
            maxLength={80}
            aria-label={t.search}
            placeholder={t.searchPlaceholder}
            className="h-full min-w-0 flex-1 bg-transparent px-3 text-base outline-none md:text-sm"
          />
          <button type="submit" className="me-1 grid size-10 shrink-0 place-items-center rounded-full bg-[var(--brand-950)] text-white" aria-label={t.search}>
            <ArrowRight size={18} className="rtl:rotate-180" aria-hidden="true" />
          </button>
        </div>

        <details className="group shrink-0 open:basis-full">
          <summary className="flex h-12 cursor-pointer list-none items-center justify-center gap-2 rounded-full border border-[var(--border-control)] bg-white px-4 text-sm font-bold marker:hidden hover:border-[var(--brand-700)] group-open:bg-[var(--brand-surface)] sm:w-fit">
            <SlidersHorizontal size={17} strokeWidth={1.8} aria-hidden="true" />
            <span className="max-sm:sr-only max-sm:group-open:not-sr-only">{t.filter}</span>
            {activeCount > 0 && (
              <span className="grid size-5 place-items-center rounded-full bg-[var(--brand-700)] text-xs font-bold text-white">
                {activeCount}
              </span>
            )}
          </summary>

          <div className="mt-2 rounded-2xl border border-[var(--border-subtle)] bg-white p-4 shadow-[var(--shadow-card)] sm:p-6">
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              <label className="block text-sm font-bold text-[var(--text-strong)]">
                {t.sort}
                <select name="sort" defaultValue={filters.sort} className="mt-2 h-12 w-full rounded-xs border border-[var(--border-control)] bg-white px-3 text-base font-normal md:text-sm">
                  <option value="featured">{t.featured}</option>
                  <option value="price-asc">{t.lowHigh}</option>
                  <option value="price-desc">{t.highLow}</option>
                  <option value="name">{t.name}</option>
                </select>
              </label>
              <label className="block text-sm font-bold text-[var(--text-strong)]">
                {t.audience}
                <select name="category" defaultValue={filters.category ?? ""} className="mt-2 h-12 w-full rounded-xs border border-[var(--border-control)] bg-white px-3 text-base font-normal md:text-sm">
                  <option value="">{t.all}</option>
                  <option value="new">{t.new}</option>
                  <option value="women">{t.women}</option>
                  <option value="men">{t.men}</option>
                  <option value="unisex">{t.unisex}</option>
                  {collections.map(([slug, name]) => (
                    <option key={slug} value={slug}>
                      {name[locale]}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block text-sm font-bold text-[var(--text-strong)]">
                {t.price}
                <select name="price" defaultValue={filters.price ?? ""} className="mt-2 h-12 w-full rounded-xs border border-[var(--border-control)] bg-white px-3 text-base font-normal md:text-sm">
                  <option value="">{t.anyPrice}</option>
                  <option value="under-700">{t.under}</option>
                  <option value="700-900">{t.middle}</option>
                  <option value="over-900">{t.over}</option>
                </select>
              </label>
              <fieldset>
                <legend className="sr-only">{t.availability}</legend>
                <div className="grid text-sm">
                  <label className="flex min-h-11 items-center gap-3">
                    <input type="checkbox" name="sale" value="1" defaultChecked={filters.saleOnly} className="size-5 accent-[var(--brand-700)]" />
                    <span>{t.sale}</span>
                  </label>
                  {/* Made to order, everything can be bought, so there is nothing to narrow. */}
                  {!products.some((product) => product.madeToOrder) && (
                    <label className="flex min-h-11 items-center gap-3">
                      <input type="checkbox" name="stock" value="1" defaultChecked={filters.inStockOnly} className="size-5 accent-[var(--brand-700)]" />
                      <span>{t.stock}</span>
                    </label>
                  )}
                </div>
              </fieldset>
              <fieldset className="sm:col-span-2">
                <legend className="text-sm font-bold text-[var(--text-strong)]">{t.size}</legend>
                <div className="mt-2 flex flex-wrap gap-2">
                  {sizes.map((size) => (
                    <label key={size} className="cursor-pointer">
                      <input className="peer sr-only" type="checkbox" name="size" value={size} defaultChecked={filters.sizes.includes(size)} />
                      <span className="grid h-11 min-w-12 place-items-center rounded-xs border border-[var(--border-control)] px-2 text-sm font-bold peer-checked:border-[var(--brand-950)] peer-checked:bg-[var(--brand-950)] peer-checked:text-white peer-focus-visible:ring-2 peer-focus-visible:ring-[var(--brand-700)] peer-focus-visible:ring-offset-2">
                        <bdi>{size}</bdi>
                      </span>
                    </label>
                  ))}
                </div>
              </fieldset>
              <fieldset className="sm:col-span-2">
                <legend className="text-sm font-bold text-[var(--text-strong)]">{t.color}</legend>
                <div className="mt-2 flex flex-wrap gap-2">
                  {colors.map((colour) => (
                    <label key={colour.code} className="cursor-pointer">
                      <input className="peer sr-only" type="checkbox" name="color" value={colour.code} defaultChecked={filters.colors.includes(colour.code)} />
                      <span className="flex min-h-11 items-center gap-2 rounded-full border border-[var(--border-subtle)] px-3 text-sm peer-checked:border-[var(--brand-950)] peer-checked:bg-[var(--brand-100)] peer-checked:font-bold peer-focus-visible:ring-2 peer-focus-visible:ring-[var(--brand-700)] peer-focus-visible:ring-offset-2">
                        <span aria-hidden="true" className="size-4 rounded-full border border-black/25" style={{ backgroundColor: colour.swatch }} />
                        {colour.name[locale]}
                      </span>
                    </label>
                  ))}
                </div>
              </fieldset>
            </div>

            <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-[var(--border-subtle)] pt-4">
              <button type="submit" className="min-h-12 flex-1 rounded-full bg-[var(--brand-950)] px-8 text-base font-bold text-white hover:bg-[var(--brand-700)] sm:flex-none">
                {t.apply}
              </button>
              <Link href={`/${locale}/shop`} className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-[var(--text-muted)] hover:text-[var(--accent-warm)]">
                <X size={16} aria-hidden="true" />
                {t.reset}
              </Link>
            </div>
          </div>
        </details>
      </Form>
    </div>
  );
}
