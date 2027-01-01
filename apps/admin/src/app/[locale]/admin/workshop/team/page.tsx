import type { Metadata, Route } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle, ChevronLeft, ChevronRight, Download } from "lucide-react";
import { Fold } from "@/components/admin/ui";
import { loadLookups, unwrap } from "@/features/money/data";
import { isolate, money } from "@/features/money/format";
import { resolvePeriod } from "@/features/money/period";
import { PeriodPicker } from "@/features/money/ui";
import { saveWorkerAction } from "@/features/workers/actions";
import type { Team } from "@/features/workers/types";
import { Balance, field, panel, primary, secondary, Stat, WorkshopShell } from "@/features/workers/ui";
import { OnceForm, PendingButton } from "@/features/workshop/once-form";
import { isLocale } from "@/lib/i18n";

export const metadata: Metadata = {
  title: "Workers | Scrub Vibe Admin",
  robots: { index: false, follow: false },
};

export default async function WorkersPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ period?: string; from?: string; to?: string; done?: string; error?: string }>;
}) {
  const [{ locale }, query] = await Promise.all([params, searchParams]);
  if (!isLocale(locale)) notFound();
  const { supabase, lookups } = await loadLookups();
  const period = resolvePeriod(query, lookups.today, lookups.startDate);
  const team = unwrap<Team>(await supabase.rpc("workshop_team", { p_from: period.from, p_to: period.to }));
  const ar = locale === "ar";
  const base = `/${locale}/admin/workshop`;
  const Arrow = ar ? ChevronLeft : ChevronRight;
  const warnings: [boolean, string, string][] = [
    [
      team.unpriced > 0,
      ar ? `شغل من غير سعر (أجرته صفر): ${team.unpriced}. اضغط وسعّره.` : `Work with no price, so it pays nothing: ${team.unpriced}. Tap to price it.`,
      `${base}/log?missing=1`,
    ],
    [
      team.jobsWithoutPrice > 0,
      ar ? `شغلانات لسه ملهاش سعر قطعة: ${team.jobsWithoutPrice}` : `Kinds of work with no price per piece: ${team.jobsWithoutPrice}`,
      `${base}/prices`,
    ],
  ];

  return (
    <WorkshopShell
      locale={locale}
      title={ar ? "العمال" : "Workers"}
      hint={ar ? "مين اشتغل، كسب كام، أخد كام، ولسه ليه كام." : "Who worked, what they earned, what they were paid and what is still owed."}
      admin
      query={query}
      action={
        <a
          href={`/api/admin/money/export?type=workers&from=${period.from}&to=${period.to}&locale=${locale}`}
          className={secondary}
        >
          <Download size={16} aria-hidden="true" />
          {ar ? "حمّل إكسيل" : "Download for Excel"}
        </a>
      }
    >
      <PeriodPicker locale={locale} path={`${base}/team`} period={period} />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat
          strong
          label={ar ? "لسه ليهم" : "Owed now"}
          value={money(team.owed, locale)}
          hint={team.advanced ? (ar ? `وفيه ${money(team.advanced, locale)} مدفوعة مقدم` : `${money(team.advanced, locale)} was paid ahead`) : ar ? "من الأول لحد النهارده" : "All time, up to today"}
        />
        <Stat label={ar ? "كسبوا في الفترة" : "Earned in the period"} value={money(team.earned, locale)} />
        <Stat label={ar ? "اتدفع في الفترة" : "Paid in the period"} value={money(team.paid, locale)} />
        <Stat label={ar ? "قطع اتعملت" : "Pieces worked on"} value={new Intl.NumberFormat(ar ? "ar-EG" : "en-EG").format(team.pieces)} hint={ar ? "كل شغلانة على القطعة بتتعد لوحدها" : "Each kind of work on a piece counts once"} />
      </div>

      {warnings.filter(([show]) => show).map(([, text, href]) => (
        <Link key={text} href={href as Route} className="flex min-h-12 items-center gap-3 rounded-xs border border-amber-300 bg-amber-50 px-4 py-2 text-sm font-bold text-amber-950">
          <AlertTriangle size={18} aria-hidden="true" className="shrink-0" />
          {text}
        </Link>
      ))}

      <Fold title={ar ? "+ ضيف عامل" : "+ Add a worker"} open={team.workers.length === 0}>
        <OnceForm action={saveWorkerAction} className="grid gap-3 sm:grid-cols-2">
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="back" value={`${base}/team`} />
          <label className="grid gap-1 text-sm font-bold">
            {ar ? "الاسم" : "Name"}
            <input name="name" required maxLength={80} autoComplete="off" className={field} />
          </label>
          <label className="grid gap-1 text-sm font-bold">
            {ar ? "الموبايل (اختياري)" : "Phone (optional)"}
            <input name="phone" type="tel" inputMode="tel" maxLength={30} autoComplete="off" dir="ltr" className={field} />
          </label>
          <label className="grid gap-1 text-sm font-bold sm:col-span-2">
            {ar ? "ملاحظة (اختياري)" : "Note (optional)"}
            <input name="note" maxLength={500} autoComplete="off" className={field} />
          </label>
          <PendingButton className={`${primary} sm:col-span-2`}>{ar ? "ضيف العامل" : "Add worker"}</PendingButton>
        </OnceForm>
      </Fold>

      {team.workers.length === 0 ? (
        <p className={`${panel} border-dashed p-8 text-center text-sm text-[var(--text-muted)]`}>
          {ar ? "مفيش عمال لسه. ضيف أول واحد من فوق." : "No workers yet. Add the first one above."}
        </p>
      ) : (
        <ul className="grid gap-2">
          {team.workers.map((worker) => (
            <li key={worker.id}>
              <Link href={`${base}/team/${worker.id}` as Route} className={`${panel} flex min-h-16 items-center gap-3 hover:border-[#0e7468]`}>
                <span className="min-w-0 flex-1">
                  <span className="block break-words text-base font-bold">
                    {isolate(worker.name)}
                    {!worker.active && <span className="ms-2 rounded-full bg-stone-200 px-2 text-xs">{ar ? "موقوف" : "Inactive"}</span>}
                  </span>
                  <span className="block text-sm text-[var(--text-muted)]">
                    {ar
                      ? `${worker.pieces} قطعة · كسب ${money(worker.earned, locale)} · أخد ${money(worker.paid, locale)}`
                      : `${worker.pieces} pcs · earned ${money(worker.earned, locale)} · paid ${money(worker.paid, locale)}`}
                  </span>
                </span>
                <Balance amount={worker.balance} locale={locale} />
                <Arrow size={18} aria-hidden="true" className="shrink-0" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </WorkshopShell>
  );
}
