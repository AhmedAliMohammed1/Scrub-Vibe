"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { useDialogFocus } from "@/components/ui/use-dialog-focus";
import type { Locale } from "@/lib/i18n";
import type { Audience, FitPreference, FitProfile, MeasurementUnit, ProductSizeChart, SizeCategory } from "@/features/catalog/size-guide-types";
import { baseSize, chartFor, readInput, recommendSize, rowsForProduct, sizeLabelFor, type FitField } from "@/features/catalog/size-guide";
import { saveFit, type SavedFit } from "@/features/catalog/fit-profile";
import { SizeFinder, type FitInputs } from "./size-finder";
import { SizeChartView } from "./size-chart-view";
import { SizeMeasureHelp } from "./size-measure-help";
import { say } from "./size-guide-text";

type Props = {
  isOpen: boolean;
  onClose: () => void;
  chart: ProductSizeChart;
  category: SizeCategory;
  productTitle: string;
  /** Every size the product is sold in, as labelled on the page. */
  sizes: string[];
  locale: Locale;
  currentSize: string;
  savedFit: SavedFit;
  onSelectSize?: (size: string) => void;
  /** The shopper changed their details and they now point to a size this product has. */
  onMeasured?: () => void;
};

const fields: FitField[] = ["heightCm", "weightKg", "chest", "shoulder", "waist", "hips", "thigh"];
type Tab = "finder" | "chart" | "help";

export function SizeGuideDialog({ isOpen, onClose, chart, category, productTitle, sizes, locale, currentSize, savedFit, onSelectSize, onMeasured }: Props) {
  const ar = locale === "ar";
  const [tab, setTab] = useState<Tab>("finder");
  const [unit, setUnit] = useState<MeasurementUnit>("cm");
  const [audience, setAudience] = useState<Audience>(category === "unisex" ? (savedFit.audience ?? "women") : category);
  const [preference, setPreference] = useState<FitPreference>(savedFit.preference);
  const [inputs, setInputs] = useState<FitInputs>(() =>
    Object.fromEntries(fields.flatMap((field) => (savedFit[field] ? [[field, { text: String(savedFit[field]), unit: "cm" }]] : []))),
  );

  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogFocus(dialogRef, isOpen);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [isOpen, onClose]);

  const profile: FitProfile = { preference };
  for (const field of fields) profile[field] = readInput(field, inputs[field]).value;
  const rows = chartFor(chart, audience);
  const suggestion = recommendSize(rowsForProduct(rows, sizes), profile, audience);
  // Unisex pieces (the lab coat, the basic top) come without trousers.
  const trousers = category !== "unisex";
  const result = suggestion && !trousers ? { ...suggestion, pantLength: null } : suggestion;
  const label = result && !result.beyondChart ? sizeLabelFor(result.size, sizes, currentSize) : null;

  if (!isOpen) return null;

  function remember(next: FitInputs, nextPreference = preference, nextAudience = audience) {
    const saved: SavedFit = { preference: nextPreference, audience: nextAudience };
    for (const field of fields) saved[field] = readInput(field, next[field]).value;
    saveFit(saved);
    const found = recommendSize(rowsForProduct(chartFor(chart, nextAudience), sizes), saved, nextAudience);
    if (found && !found.beyondChart && sizeLabelFor(found.size, sizes, currentSize)) onMeasured?.();
  }

  function changeField(field: FitField, text: string) {
    const next: FitInputs = { ...inputs, [field]: { text, unit } };
    setInputs(next);
    remember(next);
  }

  function pick(size: string) {
    const next = sizeLabelFor(size, sizes, currentSize);
    if (!next || !onSelectSize) return;
    onSelectSize(next);
    onClose();
  }

  const tabs: [Tab, string][] = [
    ["finder", ar ? "مقاسي" : "My size"],
    ["chart", ar ? "الجدول" : "Chart"],
    ["help", ar ? "إزاي تقيس" : "How to measure"],
  ];

  // On the body, so the sticky purchase column cannot trap it under the site header.
  return createPortal(
    <div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="size-guide-title" className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6">
      <div onClick={onClose} aria-hidden="true" className="absolute inset-0 bg-black/60" />

      <div className="size-sheet relative flex h-[92dvh] w-full flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:h-[min(720px,90dvh)] sm:max-w-xl sm:rounded-2xl">
        <header className="bg-[var(--brand-950)] px-4 pb-3 pt-3 text-white">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0 flex-1">
              <h2 id="size-guide-title" className="truncate text-lg font-extrabold">
                {ar ? say(audience, "اعرفي مقاسك", "اعرف مقاسك") : "Find your size"}
              </h2>
              <p className="truncate text-xs text-white/80">
                {productTitle}
                {chart.product && (ar ? " · جدول خاص بالمنتج ده" : " · this product's own chart")}
              </p>
            </div>
            <div role="group" aria-label={ar ? "وحدة القياس" : "Unit"} className="flex shrink-0 rounded-full bg-white/10 p-0.5">
              {([["cm", ar ? "سم" : "cm"], ["in", ar ? "بوصة" : "in"]] as const).map(([value, name]) => (
                <button key={value} type="button" aria-pressed={unit === value} onClick={() => setUnit(value)} className={`min-h-11 min-w-11 rounded-full px-2.5 text-sm font-bold ${unit === value ? "bg-white text-[var(--brand-950)]" : "text-white"}`}>
                  {name}
                </button>
              ))}
            </div>
            <button type="button" onClick={onClose} aria-label={ar ? "إغلاق" : "Close"} className="grid size-11 shrink-0 place-items-center rounded-full bg-white/10 hover:bg-white/20">
              <X size={22} aria-hidden="true" />
            </button>
          </div>

          {category === "unisex" && (
            <div role="group" aria-label={ar ? "المقاسات لمين" : "Sizing for"} className="mt-2 grid grid-cols-2 rounded-full bg-white/10 p-0.5">
              {([["women", ar ? "مقاسات حريمي" : "Women"], ["men", ar ? "مقاسات رجالي" : "Men"]] as const).map(([value, name]) => (
                <button key={value} type="button" aria-pressed={audience === value} onClick={() => { setAudience(value); remember(inputs, preference, value); }} className={`min-h-11 rounded-full px-3 text-sm font-bold ${audience === value ? "bg-white text-[var(--brand-950)]" : "text-white"}`}>
                  {name}
                </button>
              ))}
            </div>
          )}
        </header>

        <div
          role="tablist"
          aria-label={ar ? "أقسام دليل المقاسات" : "Size guide sections"}
          className="grid grid-cols-3 border-b border-[var(--border-subtle)]"
          onKeyDown={(event) => {
            if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
            event.preventDefault();
            const forward = event.key === (ar ? "ArrowLeft" : "ArrowRight");
            const index = tabs.findIndex(([value]) => value === tab);
            const next = tabs[(index + (forward ? 1 : -1) + tabs.length) % tabs.length][0];
            setTab(next);
            event.currentTarget.querySelector<HTMLButtonElement>(`#size-tab-${next}`)?.focus();
          }}
        >
          {tabs.map(([value, name]) => (
            <button key={value} id={`size-tab-${value}`} type="button" role="tab" aria-selected={tab === value} aria-controls="size-panel" tabIndex={tab === value ? 0 : -1} onClick={() => setTab(value)} className={`min-h-12 border-b-[3px] text-sm font-bold ${tab === value ? "border-[var(--brand-700)] text-[var(--brand-950)]" : "border-transparent text-[var(--text-muted)]"}`}>
              {name}
            </button>
          ))}
        </div>

        <div key={tab} id="size-panel" role="tabpanel" aria-labelledby={`size-tab-${tab}`} className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4">
          {tab === "finder" && (
            <SizeFinder
              locale={locale}
              audience={audience}
              unit={unit}
              inputs={inputs}
              preference={preference}
              result={result}
              productTitle={productTitle}
              soldHere={Boolean(label)}
              onChange={changeField}
              onPreference={(value) => { setPreference(value); remember(inputs, value); }}
              onShowHelp={() => setTab("help")}
            />
          )}
          {tab === "chart" && (
            <SizeChartView
              locale={locale}
              audience={audience}
              unit={unit}
              rows={rows}
              trousers={trousers}
              soldSizes={new Set(sizes.length ? sizes.map(baseSize) : rows.map((row) => row.size))}
              currentSize={currentSize}
              suggestedSize={result?.size ?? null}
              onPick={onSelectSize ? pick : undefined}
            />
          )}
          {tab === "help" && <SizeMeasureHelp locale={locale} audience={audience} />}
        </div>

        <footer className="safe-bottom border-t border-[var(--border-subtle)] bg-white px-4 pt-3 shadow-[0_-8px_24px_rgb(0_0_0/0.08)]">
          <div aria-live="polite" className="flex min-h-14 items-center gap-3">
            {result ? (
              <>
                <span className="grid size-14 shrink-0 place-items-center rounded-xl bg-[var(--brand-950)] text-xl font-extrabold text-white"><bdi>{result.size}</bdi></span>
                <p className="min-w-0 flex-1 text-sm leading-snug">
                  <strong className="block">
                    {result.beyondChart
                      ? ar ? say(audience, "محتاجة مقاس تفصيل", "محتاج مقاس تفصيل") : "You need a custom size"
                      : ar ? "مقاسك المقترح" : "Your suggested size"}
                  </strong>
                  <span className="text-[var(--text-muted)]">
                    {result.beyondChart || !label
                      ? ar ? say(audience, "مش في المقاسات الجاهزة — كلمينا واتساب", "مش في المقاسات الجاهزة — كلمنا واتساب") : "Not a ready size — ask on WhatsApp"
                      : `${label === currentSize && onSelectSize ? (ar ? "متحدد · " : "Selected · ") : ""}${
                        result.basis === "measurements"
                          ? ar ? "حسب قياساتك" : "From your measurements"
                          : ar ? "حسب وزنك" : "From your weight"}`}
                  </span>
                </p>
                {label && onSelectSize && (
                  <button type="button" onClick={() => (label === currentSize ? onClose() : pick(result.size))} className="min-h-12 shrink-0 rounded-lg bg-[var(--brand-700)] px-4 text-sm font-bold text-white hover:bg-[var(--brand-950)]">
                    {label === currentSize ? (ar ? "تمام" : "Done") : ar ? say(audience, "اختاري المقاس", "اختار المقاس") : "Use this size"}
                  </button>
                )}
              </>
            ) : (
              <p className="text-sm text-[var(--text-muted)]">
                {ar
                  ? say(audience, "اكتبي وزنك أو قياس صدرك وهيظهر مقاسك هنا.", "اكتب وزنك أو قياس صدرك وهيظهر مقاسك هنا.")
                  : "Type your weight or chest measurement and your size shows here."}
              </p>
            )}
          </div>
        </footer>
      </div>
    </div>,
    document.body,
  );
}
