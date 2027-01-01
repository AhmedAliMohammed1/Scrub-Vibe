"use client";

import { useState } from "react";
import { Ban, Check } from "lucide-react";
import { SleeveIcon } from "@/components/store/sleeve-picker";
import type { Locale } from "@/lib/i18n";

export type SleeveOption = "both" | "short" | "long" | "none";

const OPTIONS: { value: SleeveOption; ar: string; en: string; noteAr: string; noteEn: string }[] = [
  { value: "both", ar: "نص كم وكم كامل", en: "Half and full sleeve", noteAr: "العميل يختار", noteEn: "Customer chooses" },
  { value: "short", ar: "نص كم بس", en: "Half sleeve only", noteAr: "من غير اختيار", noteEn: "No choice shown" },
  { value: "long", ar: "كم كامل بس", en: "Full sleeve only", noteAr: "من غير اختيار", noteEn: "No choice shown" },
  { value: "none", ar: "مش محتاج", en: "Not needed", noteAr: "مش بيظهر في المتجر", noteEn: "Nothing shown in the shop" },
];

/** One tap answers "which sleeve lengths does this product come in?". */
export function SleeveOptionField({
  locale,
  defaultValue = "both",
  existing = false,
}: {
  locale: Locale;
  defaultValue?: SleeveOption;
  /** Editing a saved product, where changing the answer affects pieces already there. */
  existing?: boolean;
}) {
  const ar = locale === "ar";
  const [chosen, setChosen] = useState(defaultValue);
  return (
    <fieldset className="min-w-0 border border-black/10 bg-[#f8faf9] p-4 md:p-5">
      <legend className="float-start w-full text-sm font-bold text-neutral-700">{ar ? "طول الكم" : "Sleeve length"}</legend>
      <div className="clear-both grid grid-cols-2 gap-2 pt-3 lg:grid-cols-4">
        {OPTIONS.map((option) => (
          <label key={option.value} className="relative cursor-pointer">
            <input
              type="radio"
              name="sleeves"
              value={option.value}
              defaultChecked={option.value === defaultValue}
              onChange={() => setChosen(option.value)}
              className="peer sr-only"
            />
            <span className="flex h-full min-h-28 flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-black/10 bg-white p-3 text-center text-neutral-700 transition-colors hover:border-[#0e7468] peer-checked:border-[#073b36] peer-checked:bg-[#073b36] peer-checked:text-white peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[#0e7468] motion-reduce:transition-none [&_.tick]:invisible peer-checked:[&_.tick]:visible">
              <span className="flex items-center gap-1">
                {option.value === "both" ? (
                  <>
                    <SleeveIcon sleeve="short" />
                    <SleeveIcon sleeve="long" />
                  </>
                ) : option.value === "none" ? (
                  <Ban size={28} strokeWidth={1.6} aria-hidden="true" />
                ) : (
                  <SleeveIcon sleeve={option.value} />
                )}
              </span>
              <strong className="text-sm leading-snug">{ar ? option.ar : option.en}</strong>
              <span className="text-xs opacity-75">{ar ? option.noteAr : option.noteEn}</span>
              <Check size={16} strokeWidth={3} className="tick absolute end-2 top-2" aria-hidden="true" />
            </span>
          </label>
        ))}
      </div>
      <p className="mt-3 text-xs text-neutral-500" aria-live="polite">
        {existing && chosen !== defaultValue
          ? ar
            ? "اضغط حفظ عشان يتطبق. أي طول تشيله بيتخفي من المتجر ومخزونه بيفضل محفوظ."
            : "Press save to apply. A length you remove is hidden from the shop and its stock is kept."
          : ar
            ? "نفس السعر للطولين، ولكل طول مخزون لوحده."
            : "Same price for both lengths; each length has its own stock."}
      </p>
    </fieldset>
  );
}
