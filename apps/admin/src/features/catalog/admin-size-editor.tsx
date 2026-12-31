"use client";

import { useState } from "react";
import { Ruler, Check, RotateCcw } from "lucide-react";
import { Fold } from "@/components/admin/ui";
import type { Locale } from "@/lib/i18n";
import type { Audience, SizeCategory, SizeChartEntry } from "@/features/catalog/size-guide-types";
import type { AdminSizeChartOverview } from "@/features/catalog/admin-size-repository";
import {
  upsertSizeChartEntryAction,
  resetProductSizeChartToDefaultsAction,
} from "@/features/catalog/size-guide-admin-actions";

type Props = {
  overview: AdminSizeChartOverview;
  locale: Locale;
  activeTab?: string;
};

export function AdminSizeEditor({ overview, locale, activeTab: initialTab }: Props) {
  const ar = locale === "ar";
  const [selectedTab, setSelectedTab] = useState<Audience | "products">(
    initialTab === "men" || initialTab === "products" ? initialTab : "women",
  );
  const [selectedProductId, setSelectedProductId] = useState<number>(
    overview.allProducts[0]?.id || 0,
  );

  const currentCategoryEntries =
    selectedTab !== "products"
      ? overview.categoryDefaults[selectedTab] || []
      : [];

  const selectedProduct = overview.allProducts.find(
    (p) => p.id === selectedProductId,
  );
  const selectedProductOverride = overview.productOverrides.find(
    (o) => o.productId === selectedProductId,
  );

  const productCategory =
    (selectedProduct?.gender as SizeCategory) || "unisex";
  // Without its own chart the product follows the general one (women's for unisex).
  const productEntriesToDisplay = (
    selectedProductOverride?.entries ??
    overview.categoryDefaults[productCategory === "unisex" ? "women" : productCategory]
  ).map((entry) => ({ ...entry, category: productCategory }));

  return (
    <div className="grid gap-8">
      {/* Category Tabs */}
      <nav className="flex flex-wrap gap-2 border-b border-black/10 pb-4">
        {[
          { key: "women", label: ar ? "حريمي" : "Women" },
          { key: "men", label: ar ? "رجالي" : "Men" },
          { key: "products", label: ar ? "لمنتج واحد" : "One product only" },
        ].map((tab) => {
          const isActive = selectedTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setSelectedTab(tab.key as typeof selectedTab)}
              className={`min-h-11 rounded-full px-4 text-sm font-bold transition ${
                isActive
                  ? "bg-[#062f2b] text-white shadow"
                  : "border border-black/10 bg-white text-neutral-600 hover:bg-neutral-50"
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </nav>

      {/* Standard Category Tables */}
      {selectedTab !== "products" ? (
        <section className="grid gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-4 border border-black/10">
            <div>
              <h2 className="font-serif text-2xl">
                {selectedTab === "women"
                  ? ar
                    ? "القياسات القياسية لمجموعة السيدات"
                    : "Standard Women's Sizing"
                  : ar
                    ? "القياسات القياسية لمجموعة الرجال"
                    : "Standard Men's Sizing"}
              </h2>
              <p className="mt-1 text-xs text-neutral-500">
                {ar
                  ? "دي قياسات القطعة نفسها وهي مفرودة. بتظهر للعميل في كل منتجات الفئة، إلا المنتج اللي ليه جدول خاص."
                  : "These are the garment's own measurements. Shoppers see them on every product in the category, unless a product has its own chart."}
              </p>
            </div>
            <span className="flex items-center gap-1.5 text-xs font-semibold text-[#0e7468]">
              <Ruler size={16} />
              {ar ? "كل القياسات بالسنتيمتر (سم)" : "All values in centimeters (cm)"}
            </span>
          </div>

          <div className="grid gap-4">
            {currentCategoryEntries.map((entry) => (
              <SizeFold key={`${entry.category}-${entry.size}-${entry.productId ?? 0}`} entry={entry} locale={locale}>
                <SizeRowForm key={JSON.stringify(entry)} entry={entry} locale={locale} redirectTab={selectedTab} />
              </SizeFold>
            ))}
          </div>
        </section>
      ) : (
        /* Product Override Tab */
        <section className="grid gap-6">
          <div className="border border-black/10 bg-white p-5">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div className="w-full max-w-md">
                <label className="block text-xs font-bold text-neutral-500">
                  {ar ? "اختر المنتج لتخصيص مقاساته" : "Select product to customize"}
                </label>
                <select
                  value={selectedProductId}
                  onChange={(e) => setSelectedProductId(Number(e.target.value))}
                  className="mt-2 h-11 w-full border border-black/20 bg-white px-3 text-xs font-semibold"
                >
                  {overview.allProducts.map((prod) => (
                    <option key={prod.id} value={prod.id}>
                      {ar ? prod.titleAr : prod.titleEn} (
                      {prod.gender || "unisex"})
                      {prod.hasOverride
                        ? ar
                          ? " — [مقاسات مخصصة]"
                          : " — [Custom Sizing]"
                        : ar
                          ? " — (المقاس القياسي)"
                          : " — (Collection Default)"}
                    </option>
                  ))}
                </select>
              </div>

              {selectedProductOverride ? (
                <form action={resetProductSizeChartToDefaultsAction}>
                  <input type="hidden" name="productId" value={selectedProductId} />
                  <input type="hidden" name="locale" value={locale} />
                  <input type="hidden" name="redirectTab" value="products" />
                  <button
                    type="submit"
                    className="flex h-11 items-center gap-2 border border-rose-300 bg-rose-50 px-4 text-xs font-bold text-rose-800 hover:bg-rose-100"
                  >
                    <RotateCcw size={14} />
                    {ar ? "استعادة القياسات القياسية للمنتج" : "Reset to Collection Defaults"}
                  </button>
                </form>
              ) : (
                <span className="rounded bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800 border border-emerald-200">
                  ✓ {ar ? "يستخدم حالياً المقاسات القياسية للمجموعة" : "Currently using standard collection sizing"}
                </span>
              )}
            </div>

            <p className="mt-3 text-xs text-neutral-500">
              {ar
                ? "تعديل أي قياس أدناه سيحفظ نسخة مخصصة فريدة لهذا المنتج دون التأثير على بقية المنتجات."
                : "Saving changes below will create a dedicated size chart exclusively for this product."}
            </p>
          </div>

          <div className="grid gap-4">
            {productEntriesToDisplay.map((entry) => (
              <SizeFold key={`override-${selectedProductId}-${entry.size}`} entry={entry} locale={locale}>
                <SizeRowForm key={JSON.stringify(entry)} entry={{ ...entry, productId: selectedProductId }} locale={locale} redirectTab="products" />
              </SizeFold>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

/** One closed line per size, showing the numbers it holds now. */
function SizeFold({ entry, locale, children }: { entry: SizeChartEntry; locale: Locale; children: React.ReactNode }) {
  const ar = locale === "ar";
  return (
    <Fold
      title={ar ? `المقاس ${entry.size}` : `Size ${entry.size}`}
      hint={[
        `${ar ? "الصدر" : "Chest"} ${entry.chestCm}`,
        entry.waistCm && `${ar ? "الوسط" : "Waist"} ${entry.waistCm}`,
        entry.weightMaxKg && `${entry.weightMinKg ? `${entry.weightMinKg}–` : ar ? "لحد " : "up to "}${entry.weightMaxKg} ${ar ? "كجم" : "kg"}`,
        entry.estimated && (ar ? "محسوب تقديريًا" : "estimated"),
      ].filter(Boolean).join(" · ")}
    >
      {children}
    </Fold>
  );
}

function SizeRowForm({
  entry,
  locale,
  redirectTab,
}: {
  entry: SizeChartEntry;
  locale: Locale;
  redirectTab: string;
}) {
  const ar = locale === "ar";

  return (
    <form
      action={upsertSizeChartEntryAction}
      className={`border bg-white p-4 transition md:p-5 ${
        entry.productId ? "border-[#0e7468]/30 shadow-sm" : "border-black/10"
      }`}
    >
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="redirectTab" value={redirectTab} />
      <input type="hidden" name="productId" value={entry.productId ?? ""} />
      <input type="hidden" name="category" value={entry.category} />
      <input type="hidden" name="size" value={entry.size} />
      <input type="hidden" name="sortOrder" value={entry.sortOrder} />

      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-black/5 pb-3">
        <div className="flex items-center gap-3">
          <span className="flex size-9 items-center justify-center rounded bg-[#062f2b] font-serif text-base font-bold text-white">
            {entry.size}
          </span>
          <div>
            <strong className="text-xs">
              {ar ? `المقاس ${entry.size}` : `Size ${entry.size}`}
            </strong>
            <span className="ms-2 text-xs text-neutral-400">
              ({entry.category})
            </span>
          </div>
        </div>

        <button
          type="submit"
          className="flex h-11 items-center gap-1.5 bg-[#0e7468] px-4 text-xs font-bold text-white transition hover:bg-[#073b36]"
        >
          <Check size={13} />
          {ar ? "حفظ التعديل" : "Save size"}
        </button>
      </div>

      {(entry.estimated || entry.weightEstimated) && (
        <p className="mt-3 rounded border border-amber-300 bg-amber-50 p-3 text-xs font-semibold text-amber-900">
          {entry.estimated
            ? ar ? "القياسات دي محسوبة تقديريًا من المقاسات المجاورة. راجعها واحفظ علشان تتأكد." : "These measurements are calculated from the neighbouring sizes. Check them and save to confirm."
            : ar ? "أوزان المقاس ده تقديرية. اكتب أوزانكم الفعلية واحفظ." : "The weights for this size are an estimate. Enter your own and save."}
        </p>
      )}

      <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-5">
        {([
          ["chestCm", ar ? "محيط الصدر (سم)" : "Chest (cm)", entry.chestCm],
          ["shoulderCm", ar ? "عرض الكتف (سم)" : "Shoulder width (cm)", entry.shoulderCm],
          ["waistCm", ar ? "محيط الوسط (سم)" : "Waist (cm)", entry.waistCm],
          ["hipCm", ar ? "محيط الأرداف (سم)" : "Hips (cm)", entry.hipCm],
          ["thighCm", ar ? "محيط الفخذ (سم)" : "Thigh (cm)", entry.thighCm],
          ["sleeveCm", ar ? "طول الكم (سم)" : "Sleeve (cm)", entry.sleeveCm],
          ["garmentLengthCm", ar ? "طول التوب (سم)" : "Top length (cm)", entry.lengthCm],
          ["pantsLengthCm", ar ? "طول البنطلون (سم)" : "Trouser length (cm)", entry.pantsLengthCm],
          ["weightMinKg", ar ? "الوزن من (كجم)" : "Weight from (kg)", entry.weightMinKg],
          ["weightMaxKg", ar ? "الوزن لحد (كجم)" : "Weight to (kg)", entry.weightMaxKg],
        ] as const).map(([name, label, value]) => (
          <label key={name} className="grid content-end gap-1 text-xs font-bold text-neutral-600">
            {label}
            <input
              name={name}
              type="number"
              step="0.5"
              min="1"
              defaultValue={value ?? ""}
              required={name === "chestCm"}
              className="h-11 w-full border border-black/15 bg-white px-2 text-sm font-semibold text-neutral-900"
            />
          </label>
        ))}
      </div>

      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <div>
          <label className="text-xs font-bold text-neutral-400">
            {ar ? "ملاحظة المقاس (إنجليزي)" : "Fit note (English)"}
          </label>
          <input
            name="noteEn"
            aria-label={ar ? "ملاحظة بالإنجليزية" : "Note in English"}
            defaultValue={entry.noteEn ?? ""}
            maxLength={200}
            className="mt-1 h-11 w-full border border-black/10 bg-white px-2 text-xs text-neutral-600"
            placeholder="e.g. Tailored slim fit across shoulders"
          />
        </div>
        <div>
          <label className="text-xs font-bold text-neutral-400">
            {ar ? "ملاحظة المقاس (عربي)" : "Fit note (Arabic)"}
          </label>
          <input
            name="noteAr"
            aria-label={ar ? "ملاحظة بالعربية" : "Note in Arabic"}
            defaultValue={entry.noteAr ?? ""}
            maxLength={200}
            className="mt-1 h-11 w-full border border-black/10 bg-white px-2 text-xs text-neutral-600"
            placeholder="مثال: قصة مريحة متناسقة مع مرونة كاملة"
          />
        </div>
      </div>
    </form>
  );
}
