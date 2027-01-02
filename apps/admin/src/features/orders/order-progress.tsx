import { Ban, Check, CircleCheck, CircleAlert, Clock3, RotateCcw, Undo2 } from "lucide-react";
import type { Locale } from "@/lib/i18n";
import { orderLabel } from "./labels";

const stages: [en: string, ar: string][] = [
  ["Confirmed", "التأكيد"],
  ["Prepared", "التجهيز"],
  ["Sent", "الشحن"],
  ["Received", "الاستلام"],
];

/** How many stages are finished, and which one is being worked on now. */
export function orderStage(status: string, shipped: boolean, delivered: boolean): { done: number; current: number } {
  if (status === "awaiting_payment" || status === "payment_review") return { done: 0, current: 0 };
  if (status === "confirmed" || status === "processing" || status === "ready_to_ship") return { done: 1, current: 1 };
  if (status === "shipped" || status === "out_for_delivery") return { done: 2, current: 2 };
  if (status === "delivered") return { done: 4, current: -1 };
  // Closed orders show how far they got before they stopped.
  return { done: delivered ? 4 : shipped ? 3 : 0, current: -1 };
}

/** Where the order is, as four steps, with a plain sentence when it ended another way. */
export function OrderProgress({ locale, status, shipped, delivered }: { locale: Locale; status: string; shipped: boolean; delivered: boolean }) {
  const ar = locale === "ar";
  const { done, current } = orderStage(status, shipped, delivered);
  const outcome =
    status === "cancelled" ? { icon: Ban, tone: "border-neutral-300 bg-neutral-100 text-neutral-800", text: ar ? "الطلب اتلغى" : "Cancelled" }
    : status === "returned" ? { icon: Undo2, tone: "border-[#a6432b]/40 bg-[#fbefec] text-[#8f3620]", text: ar ? "الطلب رجع كله" : "Everything came back" }
    : status === "partially_returned" ? { icon: RotateCcw, tone: "border-amber-300 bg-amber-50 text-amber-900", text: ar ? "جزء من الطلب رجع" : "Part of the order came back" }
    : null;
  return (
    <div className="grid gap-2">
      <ol aria-label={ar ? "مراحل الطلب" : "Order steps"} className={`grid grid-cols-4 ${outcome ? "opacity-60" : ""}`}>
        {stages.map(([en, arabic], index) => {
          const finished = index < done;
          const now = index === current;
          return (
            <li key={en} aria-current={now ? "step" : undefined} className="relative flex min-w-0 flex-col items-center gap-1 text-center">
              {index > 0 && <span aria-hidden="true" className={`absolute top-4 h-0.5 w-[calc(100%-2.5rem)] -translate-y-1/2 ltr:right-[calc(50%+1.25rem)] rtl:left-[calc(50%+1.25rem)] ${index <= done ? "bg-[#0e7468]" : "bg-black/10"}`} />}
              <span className={`flex size-8 items-center justify-center rounded-full text-sm font-black ${finished ? "bg-[#0e7468] text-white" : now ? "border-2 border-[#073b36] bg-white text-[#073b36] ring-4 ring-[#dce9e5]" : "border border-black/20 bg-white text-neutral-500"}`}>
                {finished ? <Check size={16} aria-hidden="true" /> : index + 1}
              </span>
              <span className={`w-full truncate text-xs sm:text-sm ${now ? "font-black text-[#073b36]" : finished ? "font-semibold" : "text-neutral-500"}`}>
                {ar ? arabic : en}
                {finished && <span className="sr-only">{ar ? " تم" : " done"}</span>}
              </span>
            </li>
          );
        })}
      </ol>
      {outcome && (
        <p className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-sm font-bold ${outcome.tone}`}>
          <outcome.icon size={18} aria-hidden="true" className="shrink-0" />
          {outcome.text}
        </p>
      )}
    </div>
  );
}

const paymentTone: Record<string, "good" | "wait" | "back" | "bad"> = {
  paid: "good", cod_collected: "good",
  pending: "wait", proof_submitted: "wait", cod_due: "wait",
  refunded: "back", partially_refunded: "back",
  rejected: "bad", failed: "bad",
};
const tones = {
  good: { icon: CircleCheck, tone: "bg-[#dce9e5] text-[#073b36]" },
  wait: { icon: Clock3, tone: "bg-amber-100 text-amber-900" },
  back: { icon: Undo2, tone: "bg-slate-200 text-slate-800" },
  bad: { icon: CircleAlert, tone: "bg-red-100 text-red-800" },
};

/** The money side of the order, told by a word and an icon as well as a colour. */
export function PaymentChip({ locale, status }: { locale: Locale; status: string }) {
  const { icon: Icon, tone } = tones[paymentTone[status] ?? "wait"];
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-bold ${tone}`}>
      <Icon size={14} aria-hidden="true" />
      {orderLabel(status, locale)}
    </span>
  );
}
