// Notes the database writes itself. Anything staff typed is shown as written.
const systemNotes: Record<string, [string, string]> = {
  "Order created after phone verification": ["Order received", "تم استلام الطلب"],
  "Cash on delivery order, no deposit": ["Order received, pay on delivery", "تم استلام الطلب، والدفع عند الاستلام"],
  "COD deposit submitted for review": ["Deposit sent, waiting to be checked", "تم إرسال المقدم وبانتظار المراجعة"],
  "Payment window expired": ["The time to pay ran out", "انتهت مهلة الدفع"],
  "Payment proof approved": ["Your payment was approved", "تم قبول إيصال الدفع"],
  "Payment proof rejected": ["The payment receipt was not accepted", "إيصال الدفع اترفض"],
  "Payment confirmed by Paymob webhook": ["Card payment received", "تم استلام الدفع بالبطاقة"],
  "Paymob payment failed": ["The card payment did not go through", "الدفع بالبطاقة لم يتم"],
};

// A discount code is added to the note the database has just written: "<note> · Discount  · CODE ·  applied".
const codeSuffix = /^(.+?) · Discount\s+· (.+?) ·\s+applied$/;

export function systemNote(note: string, ar: boolean) {
  const [, base, code] = codeSuffix.exec(note) ?? [];
  const words = systemNotes[base ?? note]?.[ar ? 1 : 0];
  if (!words) return note;
  if (!code) return words;
  return `${words} · ${ar ? `تم تطبيق كود الخصم ${code}` : `Discount code ${code} applied`}`;
}
