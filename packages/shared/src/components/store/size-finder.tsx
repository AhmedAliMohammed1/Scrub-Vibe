"use client";

import { useState } from "react";
import { ChevronDown, Info, MessageCircle } from "lucide-react";
import type { Locale } from "@/lib/i18n";
import type { Audience, FitPreference, Measure, MeasurementUnit, SizeRecommendation } from "@/features/catalog/size-guide-types";
import { cmToInches, measureLimits, readInput, shownText, type FitField, type FitInput } from "@/features/catalog/size-guide";
import { measureNames, pantNames, say, verdictNames, whatsappHref } from "./size-guide-text";

export type FitInputs = Partial<Record<FitField, FitInput>>;

function Field({ field, label, hint, inputs, unit, locale, onChange }: {
  field: FitField;
  label: string;
  hint?: string;
  inputs: FitInputs;
  unit: MeasurementUnit;
  locale: Locale;
  onChange: (field: FitField, text: string) => void;
}) {
  const ar = locale === "ar";
  const [left, setLeft] = useState(false);
  const text = shownText(field, inputs[field], unit);
  const [min, max] = measureLimits[field].map((limit) => (field !== "weightKg" && unit === "in" ? Math.round(cmToInches(limit)) : limit));
  const error = readInput(field, inputs[field]).invalid && left;
  const suffix = field === "weightKg" ? (ar ? "كجم" : "kg") : unit === "cm" ? (ar ? "سم" : "cm") : (ar ? "بوصة" : "in");
  const id = `fit-${field}`;

  return (
    <div className="min-w-0">
      <label htmlFor={id} className="block text-sm font-bold text-[var(--text-strong)]">{label}</label>
      {hint && <p id={`${id}-hint`} className="text-xs text-[var(--text-muted)]">{hint}</p>}
      <div className={`mt-1.5 flex items-center rounded-lg border bg-white focus-within:ring-2 focus-within:ring-[var(--brand-700)] ${error ? "border-rose-500" : "border-[var(--border-subtle)]"}`}>
        <input
          id={id}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          enterKeyHint="done"
          value={text}
          onChange={(event) => onChange(field, event.target.value)}
          onBlur={() => setLeft(true)}
          onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }}
          aria-invalid={error}
          aria-describedby={[hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(" ") || undefined}
          className="h-12 w-full min-w-0 rounded-lg bg-transparent px-3 text-lg font-bold focus-visible:outline-none!"
        />
        <span className="pe-3 text-sm text-[var(--text-muted)]" aria-hidden="true">{suffix}</span>
      </div>
      {error && (
        <p id={`${id}-error`} role="alert" className="mt-1 text-xs font-semibold text-rose-700">
          {ar ? `رقم بين ${min} و${max} ${suffix}` : `A number from ${min} to ${max} ${suffix}`}
        </p>
      )}
    </div>
  );
}

const bodyFields: Measure[] = ["chest", "shoulder", "waist", "hips", "thigh"];

export function SizeFinder({ locale, audience, unit, inputs, preference, result, productTitle, soldHere, onChange, onPreference, onShowHelp }: {
  locale: Locale;
  audience: Audience;
  unit: MeasurementUnit;
  inputs: FitInputs;
  preference: FitPreference;
  result: SizeRecommendation | null;
  productTitle: string;
  /** The suggested size is one of this product's sizes. */
  soldHere: boolean;
  onChange: (field: FitField, text: string) => void;
  onPreference: (preference: FitPreference) => void;
  onShowHelp: () => void;
}) {
  const ar = locale === "ar";
  const [more, setMore] = useState(() => bodyFields.some((field) => inputs[field]));
  const length = (cm: number) => (unit === "in" ? cmToInches(cm) : cm);
  const unitName = unit === "cm" ? (ar ? "سم" : "cm") : (ar ? "بوصة" : "in");
  const height = readInput("heightCm", inputs.heightCm).value;
  const weight = readInput("weightKg", inputs.weightKg).value;
  const field = { inputs, unit, locale, onChange };

  const help = ar
    ? `مرحبًا، ${say(audience, "محتاجة", "محتاج")} مساعدة في المقاس: ${productTitle}${weight ? ` — وزني ${weight} كجم` : ""}${height ? ` وطولي ${height} سم` : ""}${result ? ` — المقاس المقترح ${result.size}` : ""}`
    : `Hi, I need help with the size of ${productTitle}${weight ? ` — I weigh ${weight} kg` : ""}${height ? `, height ${height} cm` : ""}${result ? ` — suggested size ${result.size}` : ""}`;

  return (
    <div className="grid gap-5">
      <p className="text-sm text-[var(--text-muted)]">
        {ar
          ? say(audience, "اكتبي وزنك وطولك وهنقولك مقاسك على طول.", "اكتب وزنك وطولك وهنقولك مقاسك على طول.")
          : "Type your weight and height and your size appears straight away."}
      </p>

      <div className="grid grid-cols-2 gap-3">
        <Field field="weightKg" label={ar ? "الوزن" : "Weight"} {...field} />
        <Field field="heightCm" label={ar ? "الطول" : "Height"} {...field} />
      </div>

      <fieldset>
        <legend className="mb-1.5 text-sm font-bold">{ar ? say(audience, "بتحبيه إزاي؟", "بتحبه إزاي؟") : "How do you like it?"}</legend>
        <div className="grid grid-cols-2 gap-2">
          {([["regular", ar ? "مظبوط" : "Regular"], ["loose", ar ? "واسع شوية" : "A bit loose"]] as const).map(([value, name]) => (
            <label key={value} className="relative">
              <input type="radio" name="fit-preference" className="peer sr-only" checked={preference === value} onChange={() => onPreference(value)} />
              <span className="flex min-h-11 cursor-pointer items-center justify-center rounded-lg border border-[var(--border-subtle)] px-3 text-sm font-bold peer-checked:border-[var(--brand-950)] peer-checked:bg-[var(--brand-950)] peer-checked:text-white peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[var(--brand-700)]">
                {name}
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="rounded-xl border border-[var(--border-subtle)]">
        <button type="button" onClick={() => setMore(!more)} aria-expanded={more} aria-controls="fit-more" className="flex min-h-14 w-full items-center justify-between gap-3 px-3 py-2 text-start">
          <span>
            <span className="block text-sm font-bold">{ar ? "دقة أعلى: قياسات الجسم" : "More accurate: body measurements"}</span>
            <span className="block text-xs text-[var(--text-muted)]">{ar ? "اختياري — أي قياس تعرفه بيفرق" : "Optional — any one of them helps"}</span>
          </span>
          <ChevronDown size={20} aria-hidden="true" className={`shrink-0 transition-transform motion-reduce:transition-none ${more ? "rotate-180" : ""}`} />
        </button>
        {more && (
          <div id="fit-more" className="border-t border-[var(--border-subtle)] p-3">
            <div className="grid grid-cols-2 gap-3">
              {bodyFields.map((measure) => (
                <Field
                  key={measure}
                  field={measure}
                  label={measureNames[measure][locale]}
                  hint={measure === "shoulder" ? (ar ? "عرض، مش محيط" : "Width, not around") : (ar ? "محيط" : "All the way around")}
                  {...field}
                />
              ))}
            </div>
            <button type="button" onClick={onShowHelp} className="mt-2 inline-flex min-h-11 items-center gap-2 text-sm font-bold text-[var(--brand-700)] underline underline-offset-4">
              <Info size={16} aria-hidden="true" />{ar ? "إزاي آخد القياسات؟" : "How do I measure?"}
            </button>
          </div>
        )}
      </div>

      {/* A weight alone can leave nothing to explain. */}
      {result && (result.checks.length > 0 || result.weightSize || result.alternative || result.pantLength || result.estimated) && (
        <section aria-label={ar ? "تفاصيل الترشيح" : "Why this size"} className="grid gap-3 rounded-xl bg-[var(--brand-surface)] p-4 text-sm">
          {result.checks.length > 0 && (
            <ul className="grid gap-2">
              {result.checks.map((item) => (
                <li key={item.measure} className="flex items-center justify-between gap-3">
                  <span className="min-w-0">
                    <strong>{measureNames[item.measure][locale]}</strong>{" "}
                    <span className="text-[var(--text-muted)]">
                      {ar ? `القطعة ${length(item.garmentCm)} ${unitName} · براح ${length(item.easeCm)}` : `garment ${length(item.garmentCm)} ${unitName} · ${length(item.easeCm)} spare`}
                    </span>
                  </span>
                  <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-bold ${verdictNames[item.verdict].tone}`}>{verdictNames[item.verdict][locale]}</span>
                </li>
              ))}
            </ul>
          )}
          {result.weightSize && (
            <p>{ar ? `وزنك وحده بيقول ${result.weightSize}، بس اعتمدنا على قياساتك لأنها أدق.` : `Your weight alone suggests ${result.weightSize}; we went by your measurements, which are more exact.`}</p>
          )}
          {result.alternative && (
            <p>
              {result.alternative.direction === "roomier"
                ? ar ? `${say(audience, "لو بتحبي", "لو بتحب")} أوسع، ${say(audience, "خدي", "خد")} ${result.alternative.size}.` : `For a looser fit, take ${result.alternative.size}.`
                : ar ? `${say(audience, "لو بتحبي", "لو بتحب")} أضيق، ${say(audience, "خدي", "خد")} ${result.alternative.size}.` : `For a closer fit, take ${result.alternative.size}.`}
            </p>
          )}
          {result.pantLength && (
            <p>
              <strong>{ar ? "طول البنطلون: " : "Trouser length: "}{pantNames[result.pantLength][locale]}.</strong>{" "}
              {result.pantLength !== "regular" && (ar ? `اكتبي طولك (${height} سم) في ملاحظات الأوردر.` : `Write your height (${height} cm) in the order note.`)}
            </p>
          )}
          {result.estimated && (
            <p className="text-[var(--text-muted)]">
              {result.basis === "weight"
                ? ar ? `ترشيح الوزن ده تقديري. ${say(audience, "ضيفي", "ضيف")} محيط الصدر علشان تتأكد.` : "This weight guide is an estimate. Add your chest measurement to be sure."
                : ar ? "قياسات المقاس ده محسوبة تقديريًا من المقاسات المجاورة." : "This size's measurements are calculated from the neighbouring sizes."}
            </p>
          )}
        </section>
      )}

      <a href={whatsappHref(help)} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-[var(--border-subtle)] px-4 text-sm font-bold">
        <MessageCircle size={17} aria-hidden="true" />
        {result && (result.beyondChart || !soldHere)
          ? ar ? say(audience, "اطلبي المقاس ده على الواتساب", "اطلب المقاس ده على الواتساب") : "Order this size on WhatsApp"
          : ar ? say(audience, "محتارة؟ كلمينا على الواتساب", "محتار؟ كلمنا على الواتساب") : "Not sure? Ask us on WhatsApp"}
      </a>
    </div>
  );
}
