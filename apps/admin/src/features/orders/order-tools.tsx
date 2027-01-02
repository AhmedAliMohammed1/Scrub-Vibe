import { ChevronDown } from "lucide-react";
import { Fold } from "@/components/admin/ui";
import type { Locale } from "@/lib/i18n";
import { updateOrderAction } from "./admin-actions";
import type { NextStepOrder } from "./next-step";

const input = "h-12 w-full rounded-xl border border-black/20 bg-white px-3 text-base focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0e7468]";
const quiet =
  "flex min-h-11 w-full touch-manipulation items-center justify-center rounded-full border border-black/20 bg-white px-4 text-sm font-bold hover:bg-[#f2f6f4] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0e7468]";

type Change = { status?: string; paymentStatus?: string };

/** Everything that is not the usual next step: tracking, fixing a mistake and cancelling. No free status lists. */
export function OrderTools({ order, locale, filter, page, details }: { order: NextStepOrder; locale: Locale; filter: string; page: number; details: string }) {
  const ar = locale === "ar";
  const say = (en: string, arabic: string) => (ar ? arabic : en);
  const status = order.status;
  const closed = ["cancelled", "returned", "partially_returned"].includes(status);
  const packing = ["confirmed", "processing", "ready_to_ship"].includes(status);
  const cod = order.payment_method === "cod";

  const hidden = (changes: Change = {}, typed: string[] = []) => {
    const values: Record<string, string> = {
      locale,
      orderId: order.id,
      currentFilter: filter,
      currentPage: String(page),
      status: changes.status ?? status,
      paymentStatus: changes.paymentStatus ?? order.payment_status,
      note: "",
      courier: order.courier ?? "",
      shipmentNumber: order.shipment_number ?? "",
      trackingUrl: order.tracking_url ?? "",
      proofStatus: "",
      seen: order.updated_at,
    };
    return Object.entries(values)
      .filter(([name]) => !typed.includes(name))
      .map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />);
  };

  const fixes: { label: string; change: Change }[] = [];
  if ((status === "awaiting_payment" || (status === "payment_review" && order.payment_status !== "proof_submitted")) && order.payment_method !== "paymob")
    fixes.push({ label: say("The customer paid: confirm the order", "العميل دفع: أكد الطلب"), change: { status: "confirmed", paymentStatus: cod ? "cod_due" : "paid" } });
  if (status === "processing" || status === "ready_to_ship")
    fixes.push({ label: say("Go back to “Confirmed”", "رجّعه «مؤكد»"), change: { status: "confirmed" } });
  if (packing)
    fixes.push({ label: say("Handed over in person (no courier)", "اتسلّم في إيده (من غير شحن)"), change: { status: "delivered", ...(cod && { paymentStatus: "cod_collected" }) } });
  if (status === "shipped")
    fixes.push({ label: say("Out for delivery", "خرج للتوصيل"), change: { status: "out_for_delivery" } });
  if (status === "shipped" || status === "out_for_delivery")
    fixes.push({ label: say("Not sent yet: go back to packing", "لسه ما اتشحنش: رجّعه للتجهيز"), change: { status: "processing" } });
  if (status === "delivered" && order.shipment_number)
    fixes.push({ label: say("Not received yet: go back to “Sent”", "العميل لسه ما استلمش: رجّعه «تم الشحن»"), change: { status: "shipped", ...(cod && order.payment_status === "cod_collected" && { paymentStatus: "cod_due" }) } });
  if (status === "delivered" && !order.shipment_number)
    fixes.push({ label: say("Not handed over: go back to packing", "ما اتسلمش: رجّعه للتجهيز"), change: { status: "processing", ...(cod && order.payment_status === "cod_collected" && { paymentStatus: "cod_due" }) } });
  if (status === "delivered" && cod && order.payment_status === "cod_collected")
    fixes.push({ label: say("The cash was not collected", "الفلوس ما اتحصلتش"), change: { paymentStatus: "cod_due" } });

  return (
    <Fold
      title={say("Tracking and corrections", "التتبع والتصحيح")}
      hint={say("Tracking link, a note to the customer, undo a step, cancel", "رابط التتبع، رسالة للعميل، تصحيح غلطة، إلغاء")}
    >
      <div className="grid gap-5">
        {details && <p className="text-sm text-neutral-600">{details}</p>}
        <form
          key={`${order.id}-${order.updated_at}`}
          action={updateOrderAction}
          className="grid gap-3 sm:grid-cols-2"
        >
          {hidden({}, ["courier", "shipmentNumber", "trackingUrl", "note"])}
          <label className="grid gap-1 text-sm font-semibold">
            {say("Courier", "شركة الشحن")}
            <input name="courier" maxLength={120} autoComplete="off" defaultValue={order.courier ?? ""} className={input} />
          </label>
          <label className="grid gap-1 text-sm font-semibold">
            {say("Shipment number", "رقم الشحنة")}
            <input name="shipmentNumber" maxLength={120} autoComplete="off" spellCheck={false} dir="ltr" defaultValue={order.shipment_number ?? ""} className={input} />
          </label>
          <label className="grid gap-1 text-sm font-semibold">
            {say("Tracking link", "رابط التتبع")}
            <input name="trackingUrl" type="url" autoComplete="off" spellCheck={false} dir="ltr" defaultValue={order.tracking_url ?? ""} className={input} />
          </label>
          <label className="grid gap-1 text-sm font-semibold">
            {say("Message to the customer", "رسالة للعميل")}
            <input name="note" maxLength={500} autoComplete="off" className={input} />
          </label>
          <button className={`${quiet} sm:col-span-2`}>{say("Save", "احفظ")}</button>
        </form>

        {fixes.length > 0 && (
          <div className="grid gap-2 border-t border-black/10 pt-4">
            <p className="text-sm font-bold">{say("Fix a mistake or a special case", "تصحيح غلطة أو حالة خاصة")}</p>
            {fixes.map((fix) => (
              <form key={fix.label} action={updateOrderAction}>
                {hidden(fix.change)}
                <button className={quiet}>{fix.label}</button>
              </form>
            ))}
          </div>
        )}

        {!closed && status !== "delivered" && status !== "shipped" && status !== "out_for_delivery" && (
          <details className="group rounded-xl border border-red-200">
            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 px-4 text-sm font-bold text-red-700 [&::-webkit-details-marker]:hidden">
              {say("Cancel this order", "إلغاء الطلب")}
              <ChevronDown size={18} aria-hidden="true" className="group-open:rotate-180" />
            </summary>
            <form action={updateOrderAction} className="grid gap-2 border-t border-red-200 p-3">
              {hidden({ status: "cancelled" })}
              <p className="text-sm">{say("A cancelled order cannot be opened again. The customer gets an email.", "الطلب الملغي مش هيتفتح تاني، والعميل هيوصله إيميل.")}</p>
              <button className="flex min-h-11 items-center justify-center rounded-full bg-red-700 px-4 text-sm font-bold text-white hover:bg-red-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700">
                {say("Yes, cancel the order", "أيوه، الغي الطلب")}
              </button>
            </form>
          </details>
        )}
      </div>
    </Fold>
  );
}
