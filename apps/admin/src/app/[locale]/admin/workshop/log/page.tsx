import type { Metadata, Route } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Download } from "lucide-react";
import { Fold } from "@/components/admin/ui";
import { loadLookups, loadStockOptions, unwrap } from "@/features/money/data";
import { money } from "@/features/money/format";
import { resolvePeriod } from "@/features/money/period";
import { Pager, PeriodPicker } from "@/features/money/ui";
import { priceUnpricedAction } from "@/features/workers/actions";
import { AddEntry } from "@/features/workers/add-entry";
import type { Prices, WorkLog } from "@/features/workers/types";
import { field, panel, primary, secondary, WorkList, WorkshopShell } from "@/features/workers/ui";
import { OnceForm, PendingButton } from "@/features/workshop/once-form";
import { isLocale } from "@/lib/i18n";

export const metadata: Metadata = {
  title: "Work log | Scrub Vibe Admin",
  robots: { index: false, follow: false },
};

const pageSize = 50;

export default async function WorkLogPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ period?: string; from?: string; to?: string; worker?: string; missing?: string; page?: string; done?: string; error?: string }>;
}) {
  const [{ locale }, query] = await Promise.all([params, searchParams]);
  if (!isLocale(locale)) notFound();
  const { supabase, lookups } = await loadLookups();
  const period = resolvePeriod(query, lookups.today, lookups.startDate);
  const page = Math.max(1, Math.trunc(Number(query.page)) || 1);
  const worker = Number(query.worker) > 0 ? Math.trunc(Number(query.worker)) : undefined;
  const missing = query.missing === "1";
  const [log, prices, variants] = await Promise.all([
    supabase.rpc("workshop_log", { p_from: period.from, p_to: period.to, p_worker: worker, p_unpriced: missing, p_limit: pageSize, p_offset: (page - 1) * pageSize }),
    supabase.rpc("workshop_prices"),
    loadStockOptions(supabase),
  ]);
  const work = unwrap<WorkLog>(log);
  const { workers, jobs } = unwrap<Prices>(prices);
  const ar = locale === "ar";
  const here = `/${locale}/admin/workshop/log`;
  const periodQuery: Record<string, string> = { period: period.name, ...(period.name === "custom" ? { from: period.from, to: period.to } : {}) };
  const keep: Record<string, string> = { ...periodQuery, ...(worker ? { worker: String(worker) } : {}), ...(missing ? { missing: "1" } : {}) };
  const back = `${here}?${new URLSearchParams(keep)}`;

  return (
    <WorkshopShell
      locale={locale}
      title={ar ? "سجل الشغل" : "Work log"}
      hint={ar ? "كل قطعة اتعملت ومين عملها وبكام." : "Every piece worked on, by whom and for how much."}
      admin
      query={query}
      action={
        <a
          href={`/api/admin/money/export?type=workers&from=${period.from}&to=${period.to}&locale=${locale}${worker ? `&worker=${worker}` : ""}`}
          className={secondary}
        >
          <Download size={16} aria-hidden="true" />
          {ar ? "حمّل إكسيل" : "Download for Excel"}
        </a>
      }
    >
      {missing ? (
        <div className={`${panel} grid gap-3`}>
          <p className="text-sm font-bold">{ar ? "الشغل اللي متسجل من غير سعر (كل التواريخ)." : "Work recorded with no price (all dates)."}</p>
          <p className="text-sm text-[var(--text-muted)]">
            {ar ? "حط الأسعار في شاشة الأسعار وبعدين اضغط الزرار ده، أو عدّل كل سطر لوحده." : "Set the prices on the Prices screen and press this button, or change each line by itself."}
          </p>
          <OnceForm action={priceUnpricedAction} className="flex flex-wrap items-center gap-3">
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="back" value={back} />
            <PendingButton className={secondary}>{ar ? "سعّرهم بالأسعار الحالية" : "Fill in today's prices"}</PendingButton>
            <Link href={here as Route} className="inline-flex min-h-11 items-center text-sm font-bold underline">{ar ? "ارجع لكل الشغل" : "Back to all work"}</Link>
          </OnceForm>
        </div>
      ) : (
        <>
          <PeriodPicker locale={locale} path={here} period={period} keep={worker ? { worker: String(worker) } : {}} />
          <form action={here} className="flex flex-wrap items-end gap-2">
            {Object.entries(periodQuery).map(([name, value]) => (
              <input key={name} type="hidden" name={name} value={value} />
            ))}
            <label className="grid min-w-0 flex-1 gap-1 text-sm font-bold sm:max-w-xs">
              {ar ? "العامل" : "Worker"}
              <select name="worker" defaultValue={worker ?? ""} className={field}>
                <option value="">{ar ? "كل العمال" : "Everyone"}</option>
                {workers.map((item) => (
                  <option key={item.id} value={item.id}>{item.name}</option>
                ))}
              </select>
            </label>
            <button type="submit" className={`${primary} h-12`}>{ar ? "اعرض" : "Show"}</button>
          </form>
        </>
      )}

      <Fold title={ar ? "+ ضيف مكافأة أو خصم أو شغل من غير أوردر" : "+ Add a bonus, deduction or work without an order"}>
        <AddEntry locale={locale} back={back} today={lookups.today} workers={workers} jobs={jobs.filter((job) => job.active)} variants={variants} />
      </Fold>

      <p className="text-sm font-bold">
        {ar ? `${work.total} سطر · ${work.pieces} قطعة · ${money(work.sum, locale)}` : `${work.total} entries · ${work.pieces} pieces · ${money(work.sum, locale)}`}
      </p>
      <WorkList rows={work.rows} locale={locale} back={back} showWorker />
      <Pager locale={locale} page={page} total={work.total} size={pageSize} href={(next) => `${here}?${new URLSearchParams({ ...keep, page: String(next) })}`} />
    </WorkshopShell>
  );
}
