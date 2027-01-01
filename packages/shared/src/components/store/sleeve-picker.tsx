"use client";

import { useId } from "react";
import { Check } from "lucide-react";
import { sleeveName, type Sleeve } from "@/features/catalog/sleeves";
import type { Locale } from "@/lib/i18n";

/** A small top drawn with half or full sleeves, so the difference is seen, not only read. */
export function SleeveIcon({ sleeve, size = 32 }: { sleeve: Sleeve; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinejoin="round"
      strokeLinecap="round"
      aria-hidden="true"
      className="shrink-0"
    >
      <path
        d={
          sleeve === "short"
            ? "M12 5 5 8 2.5 14l5 2L9 13.5V27h14V13.5L24.500 16l5-2L27 8l-7-3c-.6 2-2.1 3-4 3s-3.400-1-4-3Z"
            : "M12 5 7 7.5 2.5 25.500l4.500 1L9.500 15v12h13V15l2.500 11.500 4.500-1L25 7.5 20 5c-.6 2-2.100 3-4 3s-3.400-1-4-3Z"
        }
      />
    </svg>
  );
}

/** Half or full sleeve as two large buttons. Real radios, so arrows and screen readers work. */
export function SleevePicker({
  sleeves,
  value,
  onChange,
  locale,
  compact = false,
  tight = false,
  autoFocus = false,
}: {
  sleeves: Sleeve[];
  value?: Sleeve;
  onChange: (sleeve: Sleeve) => void;
  locale: Locale;
  compact?: boolean;
  /** For the small sheet on a product card: words only, no heading on screen. */
  tight?: boolean;
  /** For a sheet that just opened: start on the chosen length, the first question. */
  autoFocus?: boolean;
}) {
  const name = useId();
  const ar = locale === "ar";
  return (
    <fieldset className="min-w-0">
      <legend className={tight ? "sr-only" : `mb-2 font-bold text-[var(--text-strong)] ${compact ? "text-xs" : "text-sm"}`}>
        {ar ? "طول الكم" : "Sleeve length"}
        {value && <span className="font-normal text-[#0e7468]">: {sleeveName(value, locale)}</span>}
      </legend>
      <div className={`grid ${tight ? "gap-1.5" : "gap-2"} ${sleeves.length > 1 ? "grid-cols-2" : "grid-cols-1"}`}>
        {sleeves.map((sleeve) => (
          <label key={sleeve} className="relative cursor-pointer">
            <input
              type="radio"
              name={name}
              value={sleeve}
              className="peer sr-only"
              checked={value === sleeve}
              autoFocus={autoFocus && value === sleeve}
              onChange={() => onChange(sleeve)}
            />
            <span
              className={`flex items-center justify-center rounded-xl border-2 border-[var(--border-subtle)] bg-white font-bold text-[var(--text-strong)] transition-colors hover:border-[#0e7468] peer-checked:border-[#073b36] peer-checked:bg-[#073b36] peer-checked:text-white peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[#0e7468] motion-reduce:transition-none ${tight ? "min-h-11 px-0.5 text-center text-xs leading-tight" : compact ? "min-h-11 gap-1.5 whitespace-nowrap px-2 text-sm" : "min-h-16 gap-2 whitespace-nowrap px-2 text-sm"}`}
            >
              {!tight && <SleeveIcon sleeve={sleeve} size={compact ? 24 : 32} />}
              {sleeveName(sleeve, locale)}
              {!tight && value === sleeve && <Check size={16} strokeWidth={2.8} className="shrink-0" aria-hidden="true" />}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
