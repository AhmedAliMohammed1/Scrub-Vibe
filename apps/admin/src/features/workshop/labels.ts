import type { Locale } from "@/lib/i18n";

/** Why a piece came back. The keys are what the database accepts. */
export const returnReasons = {
  refused: ["Refused at the door", "رفض يستلم"],
  no_answer: ["No answer / not there", "مردش أو مش موجود"],
  size: ["Size", "المقاس"],
  colour: ["Colour", "اللون"],
  changed_mind: ["Changed their mind", "غيّر رأيه"],
  defect: ["Fault in the piece", "عيب في القطعة"],
  shipping_damage: ["Damaged on the way", "اتبهدلت في الشحن"],
  other: ["Something else", "سبب تاني"],
} as const;

/** What is wrong with a piece that cannot go back on the shelf as it is. */
export const pieceProblems = {
  sewing: ["Sewing", "خياطة"],
  fabric: ["Fabric", "قماش"],
  stain: ["Stain or dirt", "بقعة أو وسخ"],
  wrong_size: ["Wrong size made", "اتعملت بمقاس غلط"],
  wrong_colour: ["Wrong colour made", "اتعملت بلون غلط"],
  shipping_damage: ["Damaged on the way", "اتبهدلت في الشحن"],
  other: ["Something else", "حاجة تانية"],
} as const;

export type ReturnReason = keyof typeof returnReasons;
export type PieceProblem = keyof typeof pieceProblems;

const pick = (table: Record<string, readonly [string, string]>, code: string | null, locale: Locale) =>
  code ? (table[code]?.[locale === "ar" ? 1 : 0] ?? code) : "";

export const reasonName = (code: string | null, locale: Locale) => pick(returnReasons, code, locale);
export const problemName = (code: string | null, locale: Locale) => pick(pieceProblems, code, locale);

const errors: Record<string, [string, string]> = {
  STALE_SCREEN: [
    "The number changed after this screen opened. Check the new number before recording.",
    "العدد اتغيّر من ساعة ما فتحت الشاشة. راجع العدد الجديد قبل ما تسجّل.",
  ],
  INVALID_QUANTITY: ["Check the number of pieces and try again.", "راجع عدد القطع وجرّب تاني."],
  INVALID_AMOUNT: ["Type the amount as a number.", "اكتب المبلغ أرقام."],
  PROBLEM_REQUIRED: ["Choose what is wrong with the piece.", "اختار المشكلة اللي في القطعة."],
  ALREADY_INSPECTED: ["This was already checked. Refresh the page.", "القطعة دي اتفحصت خلاص. حدّث الصفحة."],
  NOT_FOUND: ["This record was changed or removed. Refresh the page.", "السجل ده اتغيّر أو اتشال. حدّث الصفحة."],
  ORDER_NOT_FOUND: ["The order was not found.", "الطلب مش موجود."],
  ORDER_NOT_SENT: ["Only a sent or delivered order can come back.", "الرجوع للطلبات اللي اتشحنت أو اتسلمت بس."],
  RETURN_REQUEST_OPEN: [
    "This order has an open return request. Finish it from Returns & offers.",
    "الطلب عليه طلب استرجاع مفتوح. خلّصه من «المرتجعات والعروض».",
  ],
  REASON_REQUIRED: ["Choose why it came back.", "اختار رجع ليه."],
  INVALID_DAYS: ["The days must be between 1 and 60, the first not above the second.", "الأيام من ١ لـ ٦٠، والأولى مش أكبر من التانية."],
  BEFORE_START: [
    "The accounts have not started yet. Record the pieces without the amount.",
    "الحسابات لسه ما بدأتش. سجّل القطع من غير المبلغ.",
  ],
  WORK_TOO_MANY: [
    "That is more pieces than there are for this work. A worker may already be recorded for them.",
    "ده أكتر من عدد القطع للشغلانة دي. ممكن يكون فيه عامل متسجل عليها خلاص.",
  ],
  WORKER_NOT_FOUND: ["Choose a worker who is still active.", "اختار عامل شغال."],
  JOB_NOT_FOUND: ["Choose the kind of work.", "اختار الشغلانة."],
  ALREADY_SAVED: [
    "This was already saved. Check the list before sending it again.",
    "ده اتسجل قبل كده. شوف القايمة قبل ما تبعته تاني.",
  ],
  JOB_IN_USE: [
    "Work is recorded on it, so it can only be switched off.",
    "متسجل عليها شغل، فتقدر توقفها بس.",
  ],
  NAME_TAKEN: ["That name is already used.", "الاسم ده موجود قبل كده."],
  NAME_REQUIRED: ["Type the name.", "اكتب الاسم."],
  RATE_TARGET_REQUIRED: ["Choose a worker or a product for this price.", "اختار عامل أو منتج للسعر ده."],
  DATE_REQUIRED: ["Choose the date.", "اختار التاريخ."],
  DATE_IN_FUTURE: ["The date cannot be after today.", "التاريخ مينفعش يكون بعد النهارده."],
  FORBIDDEN: ["Your account is not allowed to do this.", "حسابك مش مسموح له يعمل كده."],
};

export function workshopError(message: string, locale: Locale) {
  const code = Object.keys(errors).find((key) => message.includes(key));
  const fallback: [string, string] = ["It did not save. Try again.", "ما اتحفظش. جرّب تاني."];
  return (code ? errors[code] : fallback)[locale === "ar" ? 1 : 0];
}
