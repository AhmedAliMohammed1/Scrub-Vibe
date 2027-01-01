"use client";

import { Loader2 } from "lucide-react";
import { useState } from "react";
import type { Locale } from "@/lib/i18n";
import { formatMoney } from "@/lib/money";
import { useKeptForm } from "@/lib/use-kept-form";
import { savePayFullDiscountAction, type PromotionActionState } from "@/features/promotions/admin-actions";
import {
  formatCairo,
  payFullDiscountMinor,
  payFullLabel,
  payFullStatus,
  toCairoInput,
  type PayFullSettings,
} from "@/features/promotions/pay-full";

const initialState: PromotionActionState = { status: "idle", message: "" };
const inputClass =
  "mt-2 h-11 w-full rounded-xs border border-black/15 bg-white px-3 text-base outline-none focus-visible:border-[#0e7468] focus-visible:ring-2 focus-visible:ring-[#0e7468]/30";
// A round order, to show staff what the percentage means in pounds.
const EXAMPLE_MINOR = 100_000;

export function PayFullForm({
  locale,
  settings,
  orders,
  givenMinor,
}: {
  locale: Locale;
  settings: PayFullSettings;
  /** Orders that took the offer, and what it came to. */
  orders: number;
  givenMinor: number;
}) {
  const ar = locale === "ar";
  const [state, action, pending, keepTyped] = useKeptForm(savePayFullDiscountAction, initialState);
  const [percent, setPercent] = useState(settings.percentBp ? String(settings.percentBp / 100) : "5");
  const status = payFullStatus(settings);
  const rate = Number(percent);
  const example = rate > 0 && rate <= 50 ? payFullDiscountMinor(EXAMPLE_MINOR, Math.round(rate * 100)) : 0;

  const statusText = {
    off: ar ? "متوقف" : "Off",
    scheduled: ar ? "مجدول" : "Scheduled",
    active: ar ? "شغال دلوقتي" : "Running now",
    ended: ar ? "انتهى" : "Ended",
  }[status];
  const when =
    status === "scheduled" && settings.startsAt
      ? `${ar ? "يبدأ" : "Starts"} ${formatCairo(settings.startsAt, locale)}`
      : status === "active" && settings.endsAt
        ? `${ar ? "ينتهي" : "Ends"} ${formatCairo(settings.endsAt, locale)}`
        : status === "active"
          ? ar ? "بدون تاريخ انتهاء" : "No end date"
          : "";

  return (
    <form ref={keepTyped} action={action} className="border border-black/10 bg-white p-5 md:p-6" aria-labelledby="pay-full-title">
      <input type="hidden" name="locale" value={locale} />
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id="pay-full-title" className="font-serif text-xl md:text-2xl">{payFullLabel[locale]}</h2>
          <p className="mt-1 max-w-xl text-sm text-neutral-600">
            {ar
              ? "العميل اللي يدفع الأوردر كله أونلاين بدل العربون ياخد الخصم ده."
              : "Customers who pay the whole order online, instead of a deposit, get this off."}
          </p>
        </div>
        <p className="sm:text-end">
          <span
            className={`inline-block rounded-full px-3 py-1 text-xs font-bold ${
              status === "active" ? "bg-[#0e7468] text-white" : status === "scheduled" ? "bg-[#f0f5f3] text-[#073b36] ring-1 ring-[#0e7468]" : "bg-neutral-100 text-neutral-600"
            }`}
          >
            {statusText}
          </span>
          {when && <span className="mt-1 block text-xs text-neutral-500" suppressHydrationWarning>{when}</span>}
        </p>
      </div>

      <label className="mt-4 flex min-h-11 cursor-pointer items-center gap-3 rounded-xs bg-[#f0f5f3] px-3 text-sm font-bold text-[#073b36]">
        <input type="checkbox" name="isActive" defaultChecked={settings.enabled} className="size-5 shrink-0 accent-[#0e7468]" />
        {ar ? "فعّل الخصم" : "Turn the discount on"}
      </label>

      <div className="mt-4 grid gap-4 sm:grid-cols-3">
        <label className="text-sm font-bold text-neutral-700">
          {ar ? "نسبة الخصم (%)" : "Discount (%)"}
          <input
            name="percent"
            type="number"
            inputMode="decimal"
            autoComplete="off"
            min="0.5"
            max="50"
            step="0.01"
            required
            value={percent}
            onChange={(event) => setPercent(event.target.value)}
            className={inputClass}
          />
        </label>
        <label className="text-sm font-bold text-neutral-700">
          {ar ? "يبدأ (اختياري)" : "Starts (optional)"}
          <input name="startsAt" type="datetime-local" autoComplete="off" defaultValue={toCairoInput(settings.startsAt)} className={inputClass} />
        </label>
        <label className="text-sm font-bold text-neutral-700">
          {ar ? "ينتهي (اختياري)" : "Ends (optional)"}
          <input name="endsAt" type="datetime-local" autoComplete="off" defaultValue={toCairoInput(settings.endsAt)} className={inputClass} />
        </label>
      </div>
      <p className="mt-2 text-xs leading-5 text-neutral-500">
        {ar
          ? "المواعيد بتوقيت القاهرة. سيب البداية فاضية عشان يبدأ فوراً، وسيب النهاية فاضية عشان يفضل شغال."
          : "Times are Cairo time. Leave the start empty to begin now, and the end empty to keep it running."}
      </p>
      {example > 0 && (
        <p className="mt-3 text-sm text-neutral-700">
          {ar
            ? `مثال: على منتجات بـ ${formatMoney(EXAMPLE_MINOR, locale)} العميل يوفر ${formatMoney(example, locale)}. الخصم على المنتجات مش الشحن.`
            : `Example: on ${formatMoney(EXAMPLE_MINOR, locale)} of products the customer saves ${formatMoney(example, locale)}. Delivery is not discounted.`}
        </p>
      )}

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-black/10 pt-4">
        <p className="text-xs text-neutral-500">
          {ar
            ? `استفاد منه ${orders} أوردر بإجمالي خصم ${formatMoney(givenMinor, locale)}`
            : `${orders} orders used it, ${formatMoney(givenMinor, locale)} given`}
        </p>
        <button
          disabled={pending}
          className="flex h-11 min-w-36 items-center justify-center gap-2 bg-[#073b36] px-5 text-sm font-bold text-white hover:bg-[#0e7468] focus-visible:ring-2 focus-visible:ring-[#0e7468] focus-visible:ring-offset-2 disabled:opacity-50"
        >
          {pending && <Loader2 size={15} className="animate-spin" aria-hidden="true" />}
          {ar ? "حفظ" : "Save"}
        </button>
      </div>
      <p aria-live="polite" className={`mt-2 text-sm font-semibold ${state.status === "error" ? "text-[#a6432b]" : "text-[#0e7468]"}`}>
        {state.message}
      </p>
    </form>
  );
}
