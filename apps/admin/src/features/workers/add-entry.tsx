import { isolate } from "@/features/money/format";
import type { StockOption } from "@/features/money/types";
import { OnceForm, PendingButton } from "@/features/workshop/once-form";
import type { Locale } from "@/lib/i18n";
import { addEntryAction } from "./actions";
import type { Job } from "./types";
import { field, primary, SubmissionKey } from "./ui";

/**
 * A bonus, a deduction, or pieces not tied to any order. The kind is chosen by the
 * button pressed, so no script is needed to swap the fields.
 */
export function AddEntry({
  locale,
  back,
  today,
  workerId,
  workers,
  jobs,
  variants = [],
}: {
  locale: Locale;
  back: string;
  today: string;
  workerId?: number;
  workers?: { id: number; name: string }[];
  jobs: Job[];
  variants?: StockOption[];
}) {
  const ar = locale === "ar";
  const common = (
    <>
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="back" value={back} />
      {workerId ? (
        <input type="hidden" name="worker" value={workerId} />
      ) : (
        <label className="grid min-w-0 gap-1 text-sm font-bold">
          {ar ? "العامل" : "Worker"}
          <select name="worker" required defaultValue="" className={field}>
            <option value="" disabled>{ar ? "اختار العامل…" : "Choose a worker…"}</option>
            {workers?.map((worker) => (
              <option key={worker.id} value={worker.id}>{worker.name}</option>
            ))}
          </select>
        </label>
      )}
      <label className="grid gap-1 text-sm font-bold">
        {ar ? "التاريخ" : "Date"}
        <input name="date" type="date" required max={today} defaultValue={today} className={field} />
      </label>
    </>
  );
  const note = (
    <label className="grid min-w-0 gap-1 text-sm font-bold sm:col-span-2">
      {ar ? "ملاحظة (اختياري)" : "Note (optional)"}
      <input name="note" maxLength={500} autoComplete="off" className={field} />
    </label>
  );

  return (
    <div className="grid gap-4">
      <OnceForm action={addEntryAction} className="grid gap-3 sm:grid-cols-2">
        <h3 className="text-sm font-black sm:col-span-2">{ar ? "مكافأة أو خصم" : "Bonus or deduction"}</h3>
        {common}
        <SubmissionKey />
        <label className="grid gap-1 text-sm font-bold">
          {ar ? "النوع" : "Kind"}
          <select name="kind" defaultValue="bonus" className={field}>
            <option value="bonus">{ar ? "مكافأة (تزوّد اللي ليه)" : "Bonus (adds to what is owed)"}</option>
            <option value="deduction">{ar ? "خصم (ينقّص اللي ليه)" : "Deduction (takes from it)"}</option>
          </select>
        </label>
        <label className="grid gap-1 text-sm font-bold">
          {ar ? "المبلغ (ج.م)" : "Amount (EGP)"}
          <input name="rate" type="text" inputMode="decimal" autoComplete="off" required className={`${field} tabular-nums`} />
        </label>
        {note}
        <PendingButton className={`${primary} sm:col-span-2`}>{ar ? "ضيف" : "Add"}</PendingButton>
      </OnceForm>

      {jobs.length > 0 && (
      <OnceForm action={addEntryAction} className="grid gap-3 border-t border-black/10 pt-4 sm:grid-cols-2">
        <h3 className="text-sm font-black sm:col-span-2">
          {ar ? "شغل من غير أوردر (قطع للمخزون، تصليح…)" : "Work without an order (pieces for stock, repairs…)"}
        </h3>
        {common}
        <input type="hidden" name="kind" value="piece" />
        <SubmissionKey />
        <label className="grid gap-1 text-sm font-bold">
          {ar ? "الشغلانة" : "Work"}
          <select name="job" required defaultValue={jobs[0]?.id} className={field}>
            {jobs.map((job) => (
              <option key={job.id} value={job.id}>{ar ? job.nameAr : job.nameEn}</option>
            ))}
          </select>
        </label>
        {variants.length > 0 && (
          <label className="grid min-w-0 gap-1 text-sm font-bold">
            {ar ? "القطعة (اختياري)" : "Piece (optional)"}
            <select name="variant" defaultValue="" className={field}>
              <option value="">{ar ? "— مش محددة —" : "— Not specified —"}</option>
              {variants.map((option) => (
                <option key={option.variantId} value={option.variantId}>
                  {isolate([ar ? option.productAr : option.productEn, ar ? option.optionAr : option.optionEn].filter(Boolean).join(" · "))}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="grid gap-1 text-sm font-bold">
          {ar ? "كام قطعة؟" : "How many pieces?"}
          <input name="quantity" type="number" inputMode="numeric" min="1" max="1000" required defaultValue="1" className={field} />
        </label>
        <label className="grid gap-1 text-sm font-bold">
          {ar ? "سعر القطعة (فاضي = المحفوظ)" : "Per piece (empty = saved price)"}
          <input name="rate" type="text" inputMode="decimal" autoComplete="off" className={`${field} tabular-nums`} />
        </label>
        {note}
        <PendingButton className={`${primary} sm:col-span-2`}>{ar ? "سجّل الشغل" : "Record the work"}</PendingButton>
      </OnceForm>
      )}
    </div>
  );
}
