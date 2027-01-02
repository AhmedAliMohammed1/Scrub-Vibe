import type { Locale } from "@/lib/i18n";

const labels = {
  // order status
  awaiting_payment: ["Waiting for payment", "في انتظار الدفع"],
  payment_review: ["Payment to check", "مراجعة الدفع"],
  awaiting_confirmation: ["To confirm", "بانتظار التأكيد"],
  confirmed: ["Confirmed", "مؤكد"],
  processing: ["Being packed", "قيد التجهيز"],
  ready_to_ship: ["Ready to send", "جاهز للشحن"],
  shipped: ["Sent", "تم الشحن"],
  out_for_delivery: ["Out for delivery", "خرج للتوصيل"],
  delivered: ["Delivered", "تم التسليم"],
  partially_returned: ["Partly returned", "مرتجع جزئياً"],
  cancelled: ["Cancelled", "ملغى"],
  returned: ["Returned", "مرتجع"],
  // payment status
  pending: ["Not paid yet", "لم يدفع بعد"],
  proof_submitted: ["Receipt sent", "تم إرسال الإيصال"],
  paid: ["Paid", "مدفوع"],
  partially_refunded: ["Partly refunded", "مسترد جزئياً"],
  rejected: ["Receipt rejected", "الإيصال مرفوض"],
  failed: ["Payment failed", "فشل الدفع"],
  cod_due: ["Collect on delivery", "يُحصّل عند التسليم"],
  cod_collected: ["Cash collected", "تم تحصيل النقدية"],
  refunded: ["Refunded", "تم رد المبلغ"],
  // proof status
  approved: ["Approved", "مقبول"],
  // payment method
  cod: ["Cash on delivery", "الدفع عند الاستلام"],
  vodafone_cash: ["Vodafone Cash", "فودافون كاش"],
  instapay: ["InstaPay", "إنستاباي"],
  paymob: ["Card (Paymob)", "بطاقة (Paymob)"],
  // return request type and reason
  return: ["Return", "استرجاع"],
  exchange: ["Exchange", "استبدال"],
  size: ["Wrong size", "المقاس غير مناسب"],
  colour: ["Colour", "اللون"],
  damaged: ["Damaged", "تالف"],
  incorrect: ["Wrong item", "منتج خاطئ"],
  quality: ["Quality", "الجودة"],
  changed_mind: ["Changed their mind", "غيّر رأيه"],
  other: ["Other", "سبب آخر"],
  // offers
  complete_the_look: ["Complete the look", "أكمل الإطلالة"],
  cross_sell: ["You may also like", "قد يعجبك أيضاً"],
  draft: ["Draft", "مسودة"],
  active: ["Active", "مفعّل"],
  archived: ["Archived", "مؤرشف"],
} as const;

/** Database codes in everyday words. */
export function orderLabel(code: string, locale: Locale) {
  const pair = labels[code as keyof typeof labels];
  return pair ? pair[locale === "ar" ? 1 : 0] : code.replaceAll("_", " ");
}
