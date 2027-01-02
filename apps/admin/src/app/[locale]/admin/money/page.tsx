import type { Metadata, Route } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle, ArrowDownLeft, ArrowUpRight, Wallet } from "lucide-react";
import { PageHeader } from "@/components/admin/ui";
import { loadLookups, unwrap } from "@/features/money/data";
import { accountName, money } from "@/features/money/format";
import { resolvePeriod } from "@/features/money/period";
import type { Report, ReturnReport } from "@/features/money/types";
import { Card, PeriodPicker, StartNotice } from "@/features/money/ui";
import type { Team } from "@/features/workers/types";
import { isLocale } from "@/lib/i18n";

export const metadata: Metadata = {
  title: "Money | Scrub Vibe Admin",
  robots: { index: false, follow: false },
};

export default async function MoneyPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ period?: string; from?: string; to?: string }>;
}) {
  const [{ locale }, query] = await Promise.all([params, searchParams]);
  if (!isLocale(locale)) notFound();
  const { supabase, lookups } = await loadLookups();
  const period = resolvePeriod(query, lookups.today, lookups.startDate);
  const [report, returns, team] = await Promise.all([
    supabase.rpc("money_report", { p_from: period.from, p_to: period.to }).then((result) => unwrap<Report>(result)),
    supabase.rpc("money_return_report", { p_from: period.from, p_to: period.to, p_limit: 1 }).then((result) => unwrap<ReturnReport>(result)),
    supabase.rpc("workshop_team", { p_from: period.from, p_to: period.to }).then((result) => unwrap<Team>(result)),
  ]);
  const ar = locale === "ar";
  const base = `/${locale}/admin/money`;
  const keep = new URLSearchParams({ period: period.name, ...(period.name === "custom" ? { from: period.from, to: period.to } : {}) }).toString();
  const line = (name: keyof Report["lines"]) => report.lines[name] ?? 0;
  // Read top to bottom: what sales brought in, what they cost, then the running costs.
  const groups: { title: string; total: string; rows: [string, number][] }[] = [
    {
      title: ar ? "البيع" : "Sales",
      total: ar ? "فلوس البيع" : "From sales",
      rows: [
        [ar ? "القطع اللي العملاء استلموها" : "Pieces customers received", line("sales")],
        [ar ? "الشحن اللي العملاء دفعوه" : "Delivery paid by customers", line("delivery")],
      ],
    },
    {
      title: ar ? "تكلفة البيع" : "What selling cost",
      total: ar ? "تكلفة البيع" : "Selling costs",
      rows: [
        [ar ? "تكلفة القطع" : "What the pieces cost", line("goods_cost")],
        [ar ? "شركة الشحن" : "Courier", line("courier")],
        [ar ? "أجرة العمال" : "Workers' pay", line("workers")],
        [ar ? "مرتجعات وإلغاءات" : "Returns and cancellations", line("returns")],
        [ar ? "شحن رجوع المرتجعات" : "Return delivery charges", line("return_fees")],
        [ar ? "قطع رجعت فيها مشكلة" : "Pieces that came back faulty", line("damaged")],
      ],
    },
    {
      title: ar ? "مصاريف ودخل تاني" : "Expenses and other",
      total: ar ? "مجموعهم" : "Together",
      rows: [
        ...report.expenses.map((expense): [string, number] => [ar ? expense.nameAr : expense.nameEn, expense.amount]),
        [ar ? "دخل تاني" : "Other income", line("other_income")],
        [ar ? "فرق جرد الفلوس" : "Money count differences", line("adjustment")],
      ],
    },
  ];
  const statement = groups
    .map((group) => ({ ...group, rows: group.rows.filter(([, amount]) => amount !== 0), sum: group.rows.reduce((total, [, amount]) => total + amount, 0) }))
    .filter((group) => group.rows.length > 0);
  const have = report.accounts.reduce((total, account) => total + account.closing, 0);
  const warnings: [boolean, string, string][] = [
    [report.productsWithoutCost > 0, ar ? `${report.productsWithoutCost} منتج من غير تكلفة، فالربح باين أكبر من الحقيقة. اكتبهم مرة واحدة.` : `${report.productsWithoutCost} products have no cost, so profit looks higher than it is. Type them all in one go.`, `${base}/settings#costs`],
    [report.missingCost > 0, ar ? `${report.missingCost} أوردر متسلّم ناقصه تكلفة قطعة.` : `${report.missingCost} delivered orders are missing the cost of a piece.`, `${base}/sales?${keep}`],
    [report.unpaid > 0, ar ? `${report.unpaid} أوردر اتسلّم ومفيش دفع متأكد، ففلوسه مش في الحسابات. اقبل الإيصال من الأوردرات.` : `${report.unpaid} delivered orders have no approved payment, so their money is not in the book. Approve the receipt in Orders.`, `/${locale}/admin/orders`],
    [report.estimatedCourier > 0, ar ? `${report.estimatedCourier} أوردر مصاريف شحنهم تقديرية (سعر المنطقة). عدّلها لو الشركة خدت غير كده.` : `${report.estimatedCourier} orders use an estimated courier fee (the area's price). Change it if the courier took something else.`, `${base}/sales?${keep}`],
    [report.refundMissing > 0, ar ? `${report.refundMissing} أوردر مرتجع أو ملغي ومسجلش إن العميل استرد فلوسه.` : `${report.refundMissing} returned or cancelled orders have no refund recorded.`, `${base}/sales?${keep}`],
  ];
  const shown = warnings.filter(([show]) => show);

  return (
    <>
      <PageHeader title={ar ? "الحسابات" : "Money"} hint={ar ? "كل جنيه داخل وخارج، وربحك الصافي." : "Every pound in and out, and what you really made."}>
        <div className="flex flex-wrap gap-2">
          <Link href={`${base}/sales?add=1` as Route} className="inline-flex min-h-11 items-center rounded-full bg-[#073b36] px-5 text-sm font-bold text-white">
            {ar ? "سجّل بيعة" : "Add a sale"}
          </Link>
          <Link href={`${base}/entries?do=out` as Route} className="inline-flex min-h-11 items-center rounded-full border border-black/15 bg-white px-5 text-sm font-bold">
            {ar ? "سجّل مصروف" : "Add an expense"}
          </Link>
        </div>
      </PageHeader>

      <StartNotice locale={locale} today={lookups.today} startDate={lookups.startDate} />
      <PeriodPicker locale={locale} path={base} period={period} />

      <div className="grid gap-3 md:grid-cols-3">
        <section className={`rounded-2xl p-5 text-white ${report.net < 0 ? "bg-[#8f3620]" : "bg-[#073b36]"}`}>
          <h2 className="text-sm font-bold opacity-85">{report.net < 0 ? (ar ? "صافي الخسارة" : "Net loss") : ar ? "صافي الربح" : "Net profit"}</h2>
          <p className="mt-1 text-3xl font-black tabular-nums">{money(Math.abs(report.net), locale)}</p>
          <p className="mt-2 text-sm opacity-85">
            {ar ? `${report.deliveredOrders} أوردر متسلّم · ${report.deliveredPieces} قطعة` : `${report.deliveredOrders} orders received · ${report.deliveredPieces} pieces`}
          </p>
        </section>
        <Card>
          <h2 className="flex items-center gap-2 text-sm font-bold text-[var(--text-muted)]"><ArrowDownLeft size={18} aria-hidden="true" />{ar ? "فلوس دخلت" : "Money in"}</h2>
          <p className="mt-1 text-3xl font-black tabular-nums text-[#0e7468]">{money(report.cashIn, locale)}</p>
          <p className="mt-2 text-sm text-[var(--text-muted)]">{ar ? "كل اللي اتقبض، مش ربح." : "Everything received. Not profit."}</p>
        </Card>
        <Card>
          <h2 className="flex items-center gap-2 text-sm font-bold text-[var(--text-muted)]"><ArrowUpRight size={18} aria-hidden="true" />{ar ? "فلوس خرجت" : "Money out"}</h2>
          <p className="mt-1 text-3xl font-black tabular-nums text-[#8f3620]">{money(report.cashOut, locale)}</p>
          <p className="mt-2 text-sm text-[var(--text-muted)]">{ar ? "كل اللي اتدفع، ومنه شرا البضاعة. مش خسارة." : "Everything paid, buying stock included. Not a loss."}</p>
        </Card>
      </div>

      {report.pendingCount > 0 && (
        <Link href={`${base}/sales?view=pending` as Route} className="flex min-h-12 items-center justify-between gap-3 rounded-xl border border-black/15 bg-white px-4 py-2 text-sm font-semibold">
          <span>{ar ? `${report.pendingCount} أوردر لسه ما وصلش للعميل (مش محسوبين في الربح)` : `${report.pendingCount} orders not received yet (not counted in profit)`}</span>
          <span className="shrink-0 font-bold tabular-nums">{money(report.pendingValue, locale)}</span>
        </Link>
      )}

      {returns.count > 0 && (
        <Link href={`${base}/returns?${keep}` as Route} className="flex min-h-12 items-center justify-between gap-3 rounded-xl border border-[#a6432b]/30 bg-white px-4 py-2 text-sm font-semibold hover:bg-red-50">
          <span>{ar ? `خسارة المرتجعات (${returns.count})` : `Lost on returns (${returns.count})`}</span>
          <span className="shrink-0 font-bold tabular-nums text-[#8f3620]">{money(returns.total, locale)}</span>
        </Link>
      )}

      {team.owed > 0 && (
        <Link href={`/${locale}/admin/workshop/team` as Route} className="flex min-h-12 items-center justify-between gap-3 rounded-xl border border-black/15 bg-white px-4 py-2 text-sm font-semibold hover:bg-neutral-50">
          <span>{ar ? "لسه عليك للعمال (هتتدفع من الفلوس اللي عندك)" : "Still owed to workers (comes out of the money you hold)"}</span>
          <span className="shrink-0 font-bold tabular-nums">{money(team.owed, locale)}</span>
        </Link>
      )}

      {shown.length > 0 && (
        <Card title={ar ? "عشان الرقم يبقى مظبوط" : "To make the figures exact"}>
          <ul className="grid gap-2">
            {shown.map(([, text, href]) => (
              <li key={text}>
                <Link href={href as Route} className="flex min-h-11 items-center gap-3 rounded-xl bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-950 hover:bg-amber-100">
                  <AlertTriangle size={18} aria-hidden="true" className="shrink-0" />
                  {text}
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card title={ar ? "الفلوس فين" : "Where the money is"} hint={ar ? `الرصيد لحد آخر الفترة. المجموع: ${money(have, locale)}` : `Balance at the end of the period. Total: ${money(have, locale)}`}>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {report.accounts.map((account) => (
            <Link key={account.account} href={`${base}/entries?account=${account.account}&${keep}` as Route} className="rounded-xl border border-black/10 p-3">
              <span className="flex items-center gap-2 text-sm font-bold"><Wallet size={16} aria-hidden="true" />{accountName(account.account, locale)}</span>
              <span className={`mt-1 block text-xl font-black tabular-nums ${account.closing < 0 ? "text-[#8f3620]" : ""}`}>{money(account.closing, locale)}</span>
              <span className="mt-1 block text-xs text-[var(--text-muted)]">
                {ar ? `دخل ${money(account.in, locale)} · خرج ${money(account.out, locale)}` : `In ${money(account.in, locale)} · out ${money(account.out, locale)}`}
              </span>
            </Link>
          ))}
        </div>
      </Card>

      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Card title={ar ? "الربح اتحسب إزاي" : "How the profit adds up"}>
          <table className="w-full text-sm">
            {statement.map((group) => (
              <tbody key={group.title}>
                <tr>
                  <th scope="rowgroup" colSpan={2} className="pt-3 text-start text-xs font-bold text-[var(--text-muted)]">{group.title}</th>
                </tr>
                {group.rows.map(([label, amount]) => (
                  <tr key={label} className="border-b border-black/5">
                    <th scope="row" className="py-2 text-start font-medium">{label}</th>
                    <td className={`py-2 text-end font-bold tabular-nums ${amount < 0 ? "text-[#8f3620]" : ""}`}>{money(amount, locale)}</td>
                  </tr>
                ))}
                {group.rows.length > 1 && (
                  <tr className="bg-[var(--surface-canvas)]">
                    <th scope="row" className="px-2 py-2 text-start font-bold">{group.total}</th>
                    <td className={`px-2 py-2 text-end font-black tabular-nums ${group.sum < 0 ? "text-[#8f3620]" : ""}`}>{money(group.sum, locale)}</td>
                  </tr>
                )}
              </tbody>
            ))}
            <tfoot>
              <tr>
                <th scope="row" className="pt-4 text-start text-base font-black">{report.net < 0 ? (ar ? "صافي الخسارة" : "Net loss") : ar ? "صافي الربح" : "Net profit"}</th>
                <td className="pt-4 text-end text-base font-black tabular-nums">{money(report.net, locale)}</td>
              </tr>
            </tfoot>
          </table>
          {statement.length === 0 && (
            <p className="mt-2 text-sm text-[var(--text-muted)]">{ar ? "لسه مفيش حركة في الفترة دي." : "Nothing happened in this period yet."}</p>
          )}
        </Card>

        <Card title={ar ? "نصيب الشركاء" : "Partners"} hint={ar ? "من صافي الربح، ناقص اللي كل واحد سحبه." : "Share of the net profit, less what each one has taken."}>
          {report.partners.length === 0 ? (
            <Link href={`${base}/settings` as Route} className="inline-flex min-h-11 items-center rounded-full border border-black/15 px-5 text-sm font-bold">
              {ar ? "ضيف الشركاء ونسبهم" : "Add partners and their shares"}
            </Link>
          ) : (
            <ul className="grid gap-3">
              {report.partners.map((partner) => {
                const due = partner.totalShare - partner.taken + partner.added;
                return (
                  <li key={partner.id} className="rounded-xl border border-black/10 p-3 text-sm">
                    <p className="flex justify-between gap-3 font-bold">
                      <span>{partner.name} · {partner.shareBps / 100}{ar ? "٪" : "%"}</span>
                      <span className="tabular-nums">{money(partner.periodShare, locale)}</span>
                    </p>
                    <p className="mt-1 text-xs leading-5 text-[var(--text-muted)]">
                      {ar
                        ? `من الأول: نصيبه ${money(partner.totalShare, locale)} · سحب ${money(partner.taken, locale)}${partner.added ? ` · حط ${money(partner.added, locale)}` : ""}`
                        : `All time: share ${money(partner.totalShare, locale)} · took ${money(partner.taken, locale)}${partner.added ? ` · added ${money(partner.added, locale)}` : ""}`}
                    </p>
                    <p className={`mt-1 font-bold ${due < 0 ? "text-[#8f3620]" : "text-[#0e7468]"}`}>
                      {due < 0
                        ? partner.totalShare < 0
                          ? ar ? `عليه ${money(-due, locale)} بسبب الخسارة` : `Short ${money(-due, locale)} because of the loss`
                          : ar ? `سحب زيادة ${money(-due, locale)}` : `Took ${money(-due, locale)} too much`
                        : ar ? `لسه ليه ${money(due, locale)}` : `Still owed ${money(due, locale)}`}
                    </p>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
