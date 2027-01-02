import type { Route } from "next";
import Link from "next/link";
import { Check, PackageCheck, Scissors, Truck, X } from "lucide-react";
import type { Locale } from "@/lib/i18n";
import { updateOrderAction } from "@/features/orders/admin-actions";
import { orderMadeAction } from "@/features/workshop/actions";
import { OnceForm, PendingButton } from "@/features/workshop/once-form";

export type NextStepOrder = {
  id: string;
  status: string;
  payment_status: string;
  payment_method: string;
  courier: string | null;
  shipment_number: string | null;
  tracking_url: string | null;
  updated_at: string;
  payment_proofs: { status: string }[];
  order_items: { quantity: number; allocated?: number }[];
};

const primary =
  "flex min-h-12 items-center justify-center gap-2 rounded-full bg-[#073b36] px-5 text-base font-bold text-white hover:bg-[#0e7468]";
const field = "h-12 w-full border border-black/15 bg-white px-3 text-base";

/** The one thing that usually happens next to this order, as one button. */
export function NextStep({
  order,
  locale,
  filter,
  page,
}: {
  order: NextStepOrder;
  locale: Locale;
  filter: string;
  page: number;
}) {
  const ar = locale === "ar";
  const closed = ["cancelled", "returned", "partially_returned"].includes(order.status);
  const proofWaiting = !closed && order.payment_proofs.some((proof) => proof.status === "pending");
  const cashDue = order.payment_method === "cod" && order.payment_status === "cod_due";

  // Every field the update expects, so a quick button changes only what it says.
  const hidden = (changes: { status?: string; paymentStatus?: string } = {}, typed: string[] = []) => {
    const values: Record<string, string> = {
      locale,
      orderId: order.id,
      currentFilter: filter,
      currentPage: String(page),
      status: changes.status ?? order.status,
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

  const note = (text: string) => (
    <p className="rounded-xs bg-[#f2f6f4] px-4 py-3 text-sm font-semibold text-neutral-700">{text}</p>
  );

  if (proofWaiting)
    return (
      <form action={updateOrderAction} className="grid gap-3 rounded-xs border border-amber-300 bg-amber-50 p-4">
        {hidden({}, ["note", "proofStatus"])}
        <p className="text-base font-bold">
          {ar ? "هل وصل المبلغ؟ راجع الإيصال ثم اختر." : "Did the money arrive? Check the receipt, then choose."}
        </p>
        <label className="grid gap-1 text-sm font-semibold">
          {ar ? "رسالة للعميل (اختياري)" : "Message to the customer (optional)"}
          <input name="note" maxLength={500} className={field} />
        </label>
        <div className="grid gap-2 sm:grid-cols-2">
          <button name="proofStatus" value="approved" className={primary}>
            <Check size={18} aria-hidden="true" />
            {ar ? "نعم، اقبل الإيصال" : "Yes, approve receipt"}
          </button>
          <button
            name="proofStatus"
            value="rejected"
            className="flex min-h-12 items-center justify-center gap-2 rounded-full border border-red-300 bg-white px-5 text-base font-bold text-red-700 hover:bg-red-50"
          >
            <X size={18} aria-hidden="true" />
            {ar ? "لا، ارفض الإيصال" : "No, reject receipt"}
          </button>
        </div>
      </form>
    );

  // Nothing was paid first, so a person agrees the order with the customer before any work starts.
  if (order.status === "payment_review" && cashDue)
    return (
      <form action={updateOrderAction} className="grid gap-3 rounded-xs border border-amber-300 bg-amber-50 p-4">
        {hidden({ status: "confirmed" })}
        <p className="text-base font-bold">
          {ar
            ? "أوردر من غير عربون. أكده مع العميل على واتساب أو بالتليفون، وبعدين دوس تأكيد."
            : "No deposit on this order. Confirm it with the customer on WhatsApp or by phone, then press confirm."}
        </p>
        <button className={primary}>
          <Check size={18} aria-hidden="true" />
          {ar ? "أكدت مع العميل" : "Confirmed with the customer"}
        </button>
      </form>
    );

  const toMake = order.order_items.reduce((sum, item) => sum + Math.max(0, item.quantity - (item.allocated ?? item.quantity)), 0);
  const packing = ["confirmed", "processing", "ready_to_ship"].includes(order.status);

  if (packing && toMake > 0)
    return (
      <div className="grid gap-3 rounded-xs border border-amber-300 bg-amber-50 p-4">
        <p className="text-base font-bold">
          {ar ? `مستني تصنيع ${toMake} قطعة. لما تخلص دوس «تم التصنيع».` : `Waiting for ${toMake} to be made. Press "Made" when done.`}
        </p>
        <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
          <OnceForm action={orderMadeAction} className="grid">
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="orderId" value={order.id} />
            <input type="hidden" name="currentFilter" value={filter} />
            <input type="hidden" name="currentPage" value={page} />
            <PendingButton className={primary}>
              <Scissors size={18} aria-hidden="true" />
              {ar ? "تم التصنيع" : "Made"}
            </PendingButton>
          </OnceForm>
          <Link
            href={`/${locale}/admin/workshop` as Route}
            className="flex min-h-12 items-center justify-center rounded-full border border-[#073b36]/30 bg-white px-5 text-base font-bold text-[#073b36]"
          >
            {ar ? "افتح الورشة" : "Open the workshop"}
          </Link>
        </div>
      </div>
    );

  if (order.status === "confirmed")
    return (
      <form action={updateOrderAction} className="grid">
        {hidden({ status: "processing" })}
        <button className={primary}>
          <PackageCheck size={18} aria-hidden="true" />
          {ar ? "ابدأ التجهيز" : "Start packing"}
        </button>
      </form>
    );

  if (order.status === "processing" || order.status === "ready_to_ship")
    return (
      <form action={updateOrderAction} className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        {hidden({ status: "shipped" }, ["shipmentNumber", "courier"])}
        <label className="grid gap-1 text-sm font-semibold">
          {ar ? "رقم الشحنة" : "Shipment number"}
          <input name="shipmentNumber" required maxLength={120} defaultValue={order.shipment_number ?? ""} className={field} />
        </label>
        <label className="grid gap-1 text-sm font-semibold">
          {ar ? "شركة الشحن (اختياري)" : "Courier (optional)"}
          <input name="courier" maxLength={120} defaultValue={order.courier ?? ""} className={field} />
        </label>
        <button className={primary}>
          <Truck size={18} aria-hidden="true" />
          {ar ? "تم الشحن" : "Mark as sent"}
        </button>
      </form>
    );

  if (order.status === "shipped" || order.status === "out_for_delivery" || (order.status === "delivered" && cashDue))
    return (
      <form action={updateOrderAction} className="grid">
        {hidden({ status: "delivered", ...(cashDue && { paymentStatus: "cod_collected" }) })}
        <button className={primary}>
          <Check size={18} aria-hidden="true" />
          {cashDue
            ? ar ? "تم التسليم واستلام المبلغ" : "Delivered and cash collected"
            : ar ? "تم التسليم" : "Mark as delivered"}
        </button>
      </form>
    );

  // The steps and the banner above already say how a finished order ended.
  if (order.status === "delivered" || closed) return null;
  return note(ar ? "في انتظار دفع العميل. لا يوجد ما تفعله الآن." : "Waiting for the customer to pay. Nothing to do yet.");
}
