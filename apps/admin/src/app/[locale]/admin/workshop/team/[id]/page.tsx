import type { Metadata, Route } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Fold } from "@/components/admin/ui";
import { loadLookups, unwrap } from "@/features/money/data";
import { accountName, accounts, day, fromMinor, isolate, money } from "@/features/money/format";
import { resolvePeriod } from "@/features/money/period";
import { Pager, PeriodPicker } from "@/features/money/ui";
import { cancelPaymentAction, payWorkerAction, saveRateAction, saveWorkerAction } from "@/features/workers/actions";
import { AddEntry } from "@/features/workers/add-entry";
import type { Prices, WorkerAccount, WorkLog } from "@/features/workers/types";
import { Balance, Confirm, field, panel, primary, secondary, Stat, SubmissionKey, WorkList, WorkshopShell } from "@/features/workers/ui";
import { OnceForm, PendingButton } from "@/features/workshop/once-form";
import { isLocale } from "@/lib/i18n";

export const metadata: Metadata = {
  title: "Worker | Scrub Vibe Admin",
  robots: { index: false, follow: false },
};

const pageSize = 50;

export default async function WorkerPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; id: string }>;
  searchParams: Promise<{ period?: string; from?: string; to?: string; page?: string; done?: string; error?: string }>;
}) {
  const [{ locale, id }, query] = await Promise.all([params, searchParams]);
  const workerId = Number(id);
  if (!isLocale(locale) || !Number.isInteger(workerId) || workerId <= 0) notFound();
  const { supabase, lookups } = await loadLookups();
  const period = resolvePeriod(query, lookups.today, lookups.startDate);
  const page = Math.max(1, Math.trunc(Number(query.page)) || 1);
  const [account, log, prices] = await Promise.all([
    supabase.rpc("workshop_worker", { p_id: workerId, p_from: period.from, p_to: period.to }),
    supabase.rpc("workshop_log", { p_from: period.from, p_to: period.to, p_worker: workerId, p_limit: pageSize, p_offset: (page - 1) * pageSize }),
    supabase.rpc("workshop_prices"),
  ]);
  if (account.error?.message.includes("WORKER_NOT_FOUND")) notFound();
  const { worker, earnedAll, paidAll, payments } = unwrap<WorkerAccount>(account);
  const work = unwrap<WorkLog>(log);
  const { jobs, rates } = unwrap<Prices>(prices);
  const ar = locale === "ar";
  const base = `/${locale}/admin/workshop`;
  const here = `${base}/team/${workerId}`;
  const keep: Record<string, string> = { period: period.name, ...(period.name === "custom" ? { from: period.from, to: period.to } : {}) };
  const back = `${here}?${new URLSearchParams(keep)}`;
  const balance = earnedAll - paidAll;
  const activeJobs = jobs.filter((job) => job.active);
  const productRates = rates.filter((rate) => rate.workerId === workerId && rate.productId !== null);

  return (
    <WorkshopShell locale={locale} title={worker.name} hint={worker.note ?? undefined} admin query={query}>
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <Link href={`${base}/team` as Route} className="inline-flex min-h-11 items-center font-bold underline">{ar ? "كل العمال" : "All workers"}</Link>
        {worker.phone && <a href={`tel:${worker.phone}`} dir="ltr" className="inline-flex min-h-11 items-center font-bold underline">{worker.phone}</a>}
        {!worker.active && <span className="rounded-full bg-stone-200 px-3 py-1 text-xs font-bold">{ar ? "موقوف" : "Inactive"}</span>}
        <Balance amount={balance} locale={locale} />
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <div className="col-span-2 lg:col-span-1">
          <Stat strong label={balance < 0 ? (ar ? "واخد زيادة" : "Paid ahead") : ar ? "لسه ليه" : "Owed now"} value={money(Math.abs(balance), locale)} />
        </div>
        <Stat label={ar ? "كسب من الأول" : "Earned, all time"} value={money(earnedAll, locale)} />
        <Stat label={ar ? "أخد من الأول" : "Paid, all time"} value={money(paidAll, locale)} />
      </div>

      <Fold title={ar ? "ادفع له" : "Pay this worker"} hint={ar ? "بتتسجل في الحسابات كفلوس خارجة" : "Goes into the accounts as money out"} open={balance > 0}>
        <OnceForm action={payWorkerAction} className="grid gap-3 sm:grid-cols-2">
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="back" value={back} />
          <input type="hidden" name="worker" value={workerId} />
          <SubmissionKey />
          <label className="grid gap-1 text-sm font-bold">
            {ar ? "المبلغ (ج.م)" : "Amount (EGP)"}
            {/* Redrawn when the balance changes, so the box never keeps an old amount. */}
            <input key={balance} name="amount" type="text" inputMode="decimal" autoComplete="off" required defaultValue={balance > 0 ? fromMinor(balance) : ""} className={`${field} tabular-nums`} />
          </label>
          <label className="grid gap-1 text-sm font-bold">
            {ar ? "يوم الدفع" : "Date paid"}
            <input name="date" type="date" required min={lookups.startDate} max={lookups.today} defaultValue={lookups.today} className={field} />
          </label>
          <label className="grid gap-1 text-sm font-bold">
            {ar ? "دفعت منين؟" : "Paid from"}
            <select name="account" defaultValue="cash" className={field}>
              {accounts.map((item) => (
                <option key={item} value={item}>{accountName(item, locale)}</option>
              ))}
            </select>
          </label>
          <label className="grid gap-1 text-sm font-bold">
            {ar ? "ملاحظة (اختياري)" : "Note (optional)"}
            <input name="note" maxLength={500} autoComplete="off" className={field} />
          </label>
          <PendingButton className={`${primary} sm:col-span-2`}>{ar ? "سجّل الدفعة" : "Record the payment"}</PendingButton>
        </OnceForm>
      </Fold>

      <Fold title={ar ? "+ مكافأة أو خصم أو شغل من غير أوردر" : "+ Bonus, deduction or work without an order"}>
        <AddEntry locale={locale} back={back} today={lookups.today} workerId={workerId} jobs={activeJobs} />
      </Fold>

      <Fold title={ar ? "أسعاره الخاصة" : "Their own prices"} hint={ar ? "سيبها فاضية عشان ياخد السعر العادي" : "Leave empty to use the usual price"}>
        <div className="grid gap-3">
          {activeJobs.map((job) => {
            const own = rates.find((rate) => rate.jobId === job.id && rate.workerId === workerId && rate.productId === null);
            return (
              <OnceForm key={job.id} action={saveRateAction} className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2">
                <input type="hidden" name="locale" value={locale} />
                <input type="hidden" name="back" value={back} />
                <input type="hidden" name="job" value={job.id} />
                <input type="hidden" name="worker" value={workerId} />
                <label className="grid min-w-0 gap-1 text-sm font-bold">
                  {ar ? `${job.nameAr} — سعر القطعة (العادي ${money(job.rate, locale)})` : `${job.nameEn} — per piece (usual ${money(job.rate, locale)})`}
                  <input name="rate" type="text" inputMode="decimal" autoComplete="off" defaultValue={fromMinor(own?.rate)} className={`${field} tabular-nums`} />
                </label>
                <PendingButton className={`${secondary} h-12`}>{ar ? "احفظ" : "Save"}</PendingButton>
              </OnceForm>
            );
          })}
          {productRates.length > 0 && (
            <ul className="grid gap-1 text-sm">
              {productRates.map((rate) => {
                const job = jobs.find((item) => item.id === rate.jobId);
                return (
                  <li key={rate.id}>
                    {ar ? job?.nameAr : job?.nameEn} · {isolate((ar ? rate.productAr : rate.productEn) ?? "")} · <strong className="tabular-nums">{money(rate.rate, locale)}</strong>
                  </li>
                );
              })}
            </ul>
          )}
          <Link href={`${base}/prices` as Route} className="inline-flex min-h-11 w-fit items-center text-sm font-bold underline">
            {ar ? "سعر لمنتج معين ← من شاشة الأسعار" : "A price for one product → Prices screen"}
          </Link>
        </div>
      </Fold>

      <Fold title={ar ? "بياناته" : "Their details"}>
        <OnceForm action={saveWorkerAction} className="grid gap-3 sm:grid-cols-2">
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="back" value={back} />
          <input type="hidden" name="id" value={workerId} />
          <input type="hidden" name="hasActive" value="1" />
          <label className="grid gap-1 text-sm font-bold">
            {ar ? "الاسم" : "Name"}
            <input name="name" required maxLength={80} autoComplete="off" defaultValue={worker.name} className={field} />
          </label>
          <label className="grid gap-1 text-sm font-bold">
            {ar ? "الموبايل (اختياري)" : "Phone (optional)"}
            <input name="phone" type="tel" inputMode="tel" maxLength={30} autoComplete="off" dir="ltr" defaultValue={worker.phone ?? ""} className={field} />
          </label>
          <label className="grid gap-1 text-sm font-bold sm:col-span-2">
            {ar ? "ملاحظة (اختياري)" : "Note (optional)"}
            <input name="note" maxLength={500} autoComplete="off" defaultValue={worker.note ?? ""} className={field} />
          </label>
          <label className="flex min-h-11 items-center gap-3 text-sm font-bold sm:col-span-2">
            <input type="checkbox" name="active" defaultChecked={worker.active} className="size-6 accent-[#073b36]" />
            {ar ? "لسه شغال معانا (يظهر في الاختيارات)" : "Still working with us (shown in the lists)"}
          </label>
          <PendingButton className={`${primary} sm:col-span-2`}>{ar ? "احفظ" : "Save"}</PendingButton>
        </OnceForm>
      </Fold>

      <PeriodPicker locale={locale} path={here} period={period} />

      <section className="grid gap-2">
        <h2 className="text-lg font-bold">{ar ? `الدفعات (${payments.length})` : `Payments (${payments.length})`}</h2>
        {payments.length === 0 ? (
          <p className="text-sm text-[var(--text-muted)]">{ar ? "مفيش دفعات في الفترة دي." : "No payments in this period."}</p>
        ) : (
          <ul className="grid gap-2">
            {payments.map((payment) => (
              <li key={payment.id} className={`${panel} flex flex-wrap items-center justify-between gap-x-4 gap-y-1`}>
                <span className="min-w-0 break-words text-sm">
                  <strong>{day(payment.date, locale)}</strong> · {accountName(payment.account, locale)}
                  {payment.note && ` · ${isolate(payment.note)}`}
                </span>
                <span className="text-base font-black tabular-nums">{money(payment.amount, locale)}</span>
                <Confirm
                  label={ar ? "إلغاء الدفعة" : "Cancel payment"}
                  question={ar ? "أيوه، الغي الدفعة" : "Yes, cancel this payment"}
                  action={cancelPaymentAction}
                  hidden={{ locale, back, id: payment.id }}
                />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="grid gap-2">
        <h2 className="text-lg font-bold">
          {ar ? `الشغل: ${work.pieces} قطعة · ${money(work.sum, locale)}` : `Work: ${work.pieces} pieces · ${money(work.sum, locale)}`}
        </h2>
        <WorkList rows={work.rows} locale={locale} back={back} showWorker={false} />
        <Pager locale={locale} page={page} total={work.total} size={pageSize} href={(next) => `${here}?${new URLSearchParams({ ...keep, page: String(next) })}`} />
      </section>
    </WorkshopShell>
  );
}
