"use client";

import { Check } from "lucide-react";
import type { Locale } from "@/lib/i18n";
import type { Audience, MeasurementUnit, SizeChartEntry } from "@/features/catalog/size-guide-types";
import { baseSize, cmToInches } from "@/features/catalog/size-guide";
import { measureNames, say } from "./size-guide-text";

const columns = [
  ["shoulder", "shoulderCm"],
  ["chest", "chestCm"],
  ["waist", "waistCm"],
  ["hips", "hipCm"],
  ["thigh", "thighCm"],
  ["sleeve", "sleeveCm"],
] as const;

export function SizeChartView({ locale, audience, unit, rows, trousers, soldSizes, currentSize, suggestedSize, onPick }: {
  locale: Locale;
  audience: Audience;
  unit: MeasurementUnit;
  rows: SizeChartEntry[];
  /** The product is a set with trousers. */
  trousers: boolean;
  /** The product's sizes, as chart size names. */
  soldSizes: Set<string>;
  currentSize: string;
  suggestedSize: string | null;
  onPick?: (size: string) => void;
}) {
  const ar = locale === "ar";
  // Rows the product does not sell are left out, except 3XL, which can be ordered apart.
  const shown = rows.filter((row) => soldSizes.has(row.size) || row.size === "3XL");
  const visible = shown.length ? shown : rows;
  const used = columns.filter(([, key]) => visible.some((row) => row[key] !== null));
  const value = (cm: number | null) => (cm === null ? "—" : unit === "in" ? cmToInches(cm) : cm);
  const unitName = unit === "cm" ? (ar ? "سم" : "cm") : (ar ? "بوصة" : "in");
  const range = (key: "lengthCm" | "pantsLengthCm") => {
    const found = visible.flatMap((row) => (row[key] === null ? [] : [row[key]]));
    if (!found.length) return null;
    const low = value(Math.min(...found));
    const high = value(Math.max(...found));
    return low === high ? `${low}` : `${low}–${high}`;
  };
  const top = range("lengthCm");
  const pants = trousers ? range("pantsLengthCm") : null;

  return (
    <div className="grid gap-3">
      <p className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
        <strong>{ar ? "دي قياسات القطعة نفسها، مش جسمك. " : "These are the garment's own measurements, not your body's. "}</strong>
        {ar
          ? say(audience, "اختاري رقم أكبر من محيط صدرك وأردافك بـ 3–5 سم على الأقل.", "اختار رقم أكبر من محيط صدرك وأردافك بـ 3–5 سم على الأقل.")
          : "Pick a number at least 3–5 cm bigger than your chest and hips."}
      </p>

      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-center text-sm">
          <caption className="sr-only">{ar ? `جدول المقاسات بـ ${unitName}` : `Size chart in ${unitName}`}</caption>
          <thead>
            <tr className="border-b-2 border-[var(--brand-950)] text-xs">
              <th scope="col" className="px-1 py-2">{ar ? "المقاس" : "Size"}</th>
              {used.map(([name]) => <th key={name} scope="col" className="px-1 py-2">{measureNames[name][locale]}</th>)}
            </tr>
          </thead>
          <tbody>
            {visible.map((row) => {
              const sold = soldSizes.has(row.size);
              const suggested = row.size === suggestedSize;
              const current = row.size === baseSize(currentSize);
              return (
                <tr key={row.size} className={`border-b border-[var(--border-subtle)] ${suggested ? "bg-emerald-100" : current ? "bg-[var(--brand-surface)]" : ""}`}>
                  <th scope="row" className="px-1 py-1.5">
                    {onPick && sold ? (
                      <button type="button" onClick={() => onPick(row.size)} aria-pressed={current} aria-label={ar ? `اختيار مقاس ${row.size}` : `Choose size ${row.size}`} className={`inline-flex min-h-11 min-w-14 items-center justify-center gap-1 rounded-lg border px-2 font-extrabold ${current ? "border-[var(--brand-950)] bg-[var(--brand-950)] text-white" : "border-[var(--brand-700)] bg-white text-[var(--brand-950)]"}`}>
                        {current && <Check size={14} aria-hidden="true" />}
                        <bdi>{row.size}</bdi>
                      </button>
                    ) : (
                      <span className="inline-flex min-h-11 min-w-14 items-center justify-center font-extrabold"><bdi>{row.size}</bdi></span>
                    )}
                    {row.weightMaxKg !== null && (
                      <span className="block text-[11px] font-normal text-[var(--text-muted)]">
                        <bdi>{row.weightEstimated && <bdi dir="ltr">≈</bdi>}{row.weightMinKg === null ? (ar ? `لحد ${row.weightMaxKg}` : `to ${row.weightMaxKg}`) : `${row.weightMinKg}–${row.weightMaxKg}`}</bdi> {ar ? "كجم" : "kg"}
                      </span>
                    )}
                    {suggested && <span className="block text-[11px] font-bold text-emerald-800">{ar ? "مقاسك" : "Yours"}</span>}
                    {!sold && <span className="block text-[11px] font-normal text-[var(--text-muted)]">{ar ? "بالواتساب" : "WhatsApp"}</span>}
                  </th>
                  {used.map(([name, key]) => (
                    <td key={name} className="px-1 py-1.5 text-base tabular-nums">
                      <bdi dir="ltr">
                        {row.estimated && <span aria-hidden="true" className="text-[var(--text-muted)]">≈</span>}
                        {value(row[key])}
                      </bdi>
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <ul className="grid gap-1 text-xs text-[var(--text-muted)]">
        <li>
          {ar ? `كل القياسات بالـ${unitName}.` : `All in ${unitName}.`}
          {used.some(([name]) => name === "shoulder") && (ar ? " الكتف عرض مش محيط." : " Shoulder is a width, not all the way around.")}
        </li>
        {top && <li>{ar ? `طول التوب: ${top} ${unitName}` : `Top length: ${top} ${unitName}`}{pants && (ar ? ` · طول البنطلون العادي: ${pants} ${unitName}` : ` · Regular trouser length: ${pants} ${unitName}`)}</li>}
        {audience === "women" && pants && <li>{ar ? "البنطلون قصير لأقل من 155 سم، عادي من 155 لـ 165، طويل لأكتر من 165." : "Trousers: short under 155 cm, regular 155–165, long over 165."}</li>}
        {visible.some((row) => row.estimated) && <li>{ar ? "≈ محسوب تقديريًا من المقاسات المجاورة." : "≈ calculated from the neighbouring sizes."}</li>}
      </ul>
    </div>
  );
}
