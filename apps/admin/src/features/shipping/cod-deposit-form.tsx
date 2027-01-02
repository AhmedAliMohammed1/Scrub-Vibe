"use client";

import type { Route } from "next";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import type { Locale } from "@/lib/i18n";
import { useKeptForm } from "@/lib/use-kept-form";
import { saveCodWithoutDepositAction, type ShippingZoneActionState } from "@/features/shipping/admin-actions";

const initialState: ShippingZoneActionState = { status: "idle", message: "" };

export function CodDepositForm({
  locale,
  enabled,
  freeProducts,
}: {
  locale: Locale;
  enabled: boolean;
  /** Products on sale whose deposit is 0. */
  freeProducts: number;
}) {
  const ar = locale === "ar";
  const [state, action, pending, keepTyped] = useKeptForm(saveCodWithoutDepositAction, initialState);

  return (
    <form ref={keepTyped} action={action} className="rounded-xs border border-[var(--border-subtle)] bg-white p-4 md:p-5" aria-labelledby="cod-deposit-title">
      <input type="hidden" name="locale" value={locale} />
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h2 id="cod-deposit-title" className="min-w-0 text-base font-bold md:text-lg">
          {ar ? "الدفع عند الاستلام من غير عربون" : "Cash on delivery with no deposit"}
        </h2>
        <span className={`rounded-full px-3 py-1 text-xs font-bold ${enabled ? "bg-[#0e7468] text-white" : "bg-neutral-100 text-neutral-600"}`}>
          {enabled ? (ar ? "شغال" : "On") : ar ? "متوقف" : "Off"}
        </span>
      </div>
      <p className="mt-1 max-w-2xl text-sm leading-6 text-neutral-600">
        {ar
          ? "المنتج اللي عربونه صفر يتطلب من غير أي تحويل. الأوردر بيستنى لحد ما تأكده مع العميل. المنتج اللي ليه عربون بيفضل يطلبه."
          : "A product with a 0 deposit is ordered without any transfer. The order waits until you confirm it with the customer. Products with a deposit still ask for it."}
      </p>

      <label className="mt-3 flex min-h-11 cursor-pointer items-center gap-3 rounded-xs bg-[#f0f5f3] px-3 text-sm font-bold text-[#073b36]">
        <input type="checkbox" name="isActive" defaultChecked={enabled} className="size-5 shrink-0 accent-[#0e7468]" />
        {ar ? "اسمح بالدفع عند الاستلام من غير عربون" : "Allow cash on delivery with no deposit"}
      </label>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-neutral-600">
          {ar ? `منتجات عربونها صفر دلوقتي: ${freeProducts}. ` : `Products with a 0 deposit now: ${freeProducts}. `}
          <Link href={`/${locale}/admin/products` as Route} className="inline-flex min-h-11 items-center font-bold text-[#0e7468] underline hover:text-[#073b36] focus-visible:ring-2 focus-visible:ring-[#0e7468]">
            {ar ? "غيّر عربون المنتجات" : "Change product deposits"}
          </Link>
        </p>
        <button
          disabled={pending}
          className="flex h-11 min-w-36 items-center justify-center gap-2 bg-[#073b36] px-5 text-sm font-bold text-white hover:bg-[#0e7468] focus-visible:ring-2 focus-visible:ring-[#0e7468] focus-visible:ring-offset-2 disabled:opacity-50"
        >
          {pending && <Loader2 size={15} className="animate-spin" aria-hidden="true" />}
          {ar ? "حفظ" : "Save"}
        </button>
      </div>
      <p aria-live="polite" className={`text-sm font-semibold ${state.status === "error" ? "text-[#a6432b]" : "text-[#0e7468]"}`}>
        {state.message}
      </p>
    </form>
  );
}
