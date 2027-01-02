"use client";

import { BadgePercent, CheckCircle2 } from "lucide-react";
import type { Locale } from "@/lib/i18n";
import { formatMoney } from "@/lib/money";
import { formatCairo, percentText, type PayFullOffer } from "@/features/promotions/pay-full";

/** The pay-in-full offer at the top of the checkout: what it saves, and the one tap that takes it. */
export function PayFullBanner({
  locale,
  offer,
  savingMinor,
  applied,
  onPayInFull,
  noDeposit = false,
}: {
  locale: Locale;
  offer: PayFullOffer;
  savingMinor: number;
  /** True while the chosen payment method already gets the discount. */
  applied: boolean;
  onPayInFull: () => void;
  /** This bag can be paid on delivery with nothing first. */
  noDeposit?: boolean;
}) {
  const ar = locale === "ar";
  const saving = formatMoney(savingMinor, locale);
  return (
    <div className="mt-4 flex flex-wrap items-center gap-3 rounded-xs bg-[#073b36] p-3 text-white shadow-xs sm:p-4">
      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-white/15">
        {applied ? <CheckCircle2 size={22} aria-hidden="true" /> : <BadgePercent size={22} aria-hidden="true" />}
      </span>
      <div className="min-w-0 flex-1 basis-48" aria-live="polite">
        <p className="text-balance text-base font-bold leading-snug sm:text-lg">
          {applied
            ? ar ? `وفّرت ${saving} بالدفع الكامل` : `You save ${saving} by paying in full`
            : ar ? `ادفع الأوردر كامل ووفّر ${saving}` : `Pay in full and save ${saving}`}
        </p>
        <p className="mt-0.5 text-xs leading-relaxed text-white/85">
          {ar
            ? `خصم ${percentText(offer.percentBp)} على المنتجات لما تدفع المبلغ كله أونلاين ${noDeposit ? "بدل الدفع عند الاستلام" : "بدل العربون"}.`
            : `${percentText(offer.percentBp)} off the products when you pay everything online instead of ${noDeposit ? "on delivery" : "a deposit"}.`}
          {offer.endsAt && (
            <span className="block font-bold text-white" suppressHydrationWarning>
              {ar ? "العرض لحد " : "Offer ends "}
              {formatCairo(offer.endsAt, locale)}
            </span>
          )}
        </p>
      </div>
      {!applied && (
        <button
          type="button"
          onClick={onPayInFull}
          className="min-h-11 w-full shrink-0 rounded-xs bg-white px-5 text-sm font-bold text-[#073b36] transition-colors hover:bg-[#f0f5f3] focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#073b36] sm:w-auto"
        >
          {ar ? "ادفع كامل ووفّر" : "Pay in full"}
        </button>
      )}
    </div>
  );
}
