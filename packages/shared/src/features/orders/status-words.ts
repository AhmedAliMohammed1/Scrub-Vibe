// The database stores order and payment states as codes; shoppers read these words.
const orderStatus: Record<string, [string, string]> = {
  awaiting_payment: ["Waiting for payment", "بانتظار الدفع"],
  payment_review: ["Checking the payment", "جارٍ مراجعة الدفع"],
  confirmed: ["Confirmed", "تم التأكيد"],
  processing: ["Preparing", "قيد التجهيز"],
  ready_to_ship: ["Ready", "جاهز للشحن"],
  shipped: ["Shipped", "تم الشحن"],
  out_for_delivery: ["Out for delivery", "خرج للتوصيل"],
  delivered: ["Delivered", "تم التوصيل"],
  cancelled: ["Cancelled", "ملغي"],
  returned: ["Returned", "تم الإرجاع"],
  partially_returned: ["Partly returned", "تم إرجاع جزء"],
};

const payment: Record<string, [string, string]> = {
  cod: ["Cash on delivery", "الدفع عند الاستلام"],
  vodafone_cash: ["Vodafone Cash", "فودافون كاش"],
  instapay: ["InstaPay", "إنستاباي"],
  paymob: ["Card", "بطاقة"],
  pending: ["Not paid yet", "لم يتم الدفع بعد"],
  proof_submitted: ["Receipt under review", "الإيصال قيد المراجعة"],
  paid: ["Paid", "مدفوع"],
  partially_refunded: ["Partly refunded", "مسترد جزئياً"],
  rejected: ["Receipt rejected", "الإيصال مرفوض"],
  failed: ["Payment failed", "فشل الدفع"],
  cod_due: ["Balance due on delivery", "الباقي عند الاستلام"],
  cod_collected: ["Cash collected", "تم تحصيل المبلغ"],
  refunded: ["Refunded", "تم رد المبلغ"],
};

const read = (words: Record<string, [string, string]>, code: string, ar: boolean) =>
  words[code]?.[ar ? 1 : 0] ?? code.replaceAll("_", " ");

export const orderStatusWords = (code: string, ar: boolean) => read(orderStatus, code, ar);
export const paymentWords = (code: string, ar: boolean) => read(payment, code, ar);
