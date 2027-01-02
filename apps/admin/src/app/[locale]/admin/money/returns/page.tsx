import type { Metadata, Route } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Lock } from "lucide-react";
import { Fold, PageHeader } from "@/components/admin/ui";
import { loadLookups, unwrap } from "@/features/money/data";
import { day, isolate, money } from "@/features/money/format";
import { DeleteReturnItem, ReturnItemForm } from "@/features/money/forms";
import { resolvePeriod } from "@/features/money/period";
import { ReturnBreakdown } from "@/features/money/return-breakdown";
import type { ReturnItem, ReturnReport } from "@/features/money/types";
import { Card, Pager, PeriodPicker, StartNotice } from "@/features/money/ui";
import { isLocale } from "@/lib/i18n";

export const metadata: Metadata = {
  title: "Return losses | Scrub Vibe Admin",
  robots: { index: false, follow: false },
};

const pageSize = 20;

export default async function MoneyReturnsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ period?: string; from?: string; to?: string; page?: string }>;
}) {
  const [{ locale }, query] = await Promise.all([params, searchParams]);
  if (!isLocale(locale)) notFound();
  const { supabase, lookups } = await loadLookups();
  const period = resolvePeriod(query, lookups.today, lookups.startDate);
  const page = Math.max(1, Math.trunc(Number(query.page)) || 1);
  const [report, items] = await Promise.all([
    supabase
      .rpc("money_return_report", { p_from: period.from, p_to: period.to, p_limit: pageSize, p_offset: (page - 1) * pageSize })
      .then((result) => unwrap<ReturnReport>(result)),
    supabase.rpc("money_return_item_list").then((result) => unwrap<ReturnItem[]>(result)),
  ]);
  const ar = locale === "ar";
  const base = `/${locale}/admin/money/returns`;
  const periodQuery: Record<string, string> = { period: period.name, ...(period.name === "custom" ? { from: period.from, to: period.to } : {}) };
  const href = (next: number) => `${base}?${new URLSearchParams({ ...periodQuery, page: String(next) })}`;
  const amountText = (amount: number | null) => (amount === null ? (ar ? "زي شحن الأوردر نفسه" : "Same as that order's delivery") : money(amount, locale));
  // The courier's charges and the delivery out are real money; the rest is counted here only.
  const split: [string, number, boolean][] = [
    [ar ? "الشحن رايح" : "Delivery out", report.out, true],
    [ar ? "الشحن جاي (كل اللي الشركة خدته)" : "Delivery back (all the courier took)", report.back, true],
    ...report.losses.map((loss): [string, number, boolean] => [ar ? loss.nameAr : loss.nameEn, loss.amount, false]),
  ];

  return (
    <>
      <PageHeader
        title={ar ? "خسارة المرتجعات" : "Return losses"}
        hint={ar ? "أي أوردر يرجع بيتحسب هنا لوحده." : "Every order that comes back is counted here by itself."}
      />

      <StartNotice locale={locale} today={lookups.today} startDate={lookups.startDate} />
      <PeriodPicker locale={locale} path={base} period={period} />

      <section className="rounded-2xl bg-[#8f3620] p-5 text-white">
        <h2 className="text-sm font-bold opacity-85">{ar ? "إجمالي خسارة المرتجعات" : "Total lost on returns"}</h2>
        <p className="mt-1 text-3xl font-black tabular-nums [overflow-wrap:anywhere]">{money(report.total, locale)}</p>
        <p className="mt-2 text-sm opacity-85">
          {report.count === 0
            ? ar ? "مفيش مرتجعات في الفترة دي." : "No returns in this period."
            : ar
              ? `عدد المرتجعات: ${report.count} · المتوسط ${money(Math.round(report.total / report.count), locale)}`
              : `${report.count} ${report.count === 1 ? "return" : "returns"} · ${money(Math.round(report.total / report.count), locale)} on average`}
        </p>
      </section>

      {report.count > 0 && (
        <Card title={ar ? "الخسارة راحت فين" : "Where it went"}>
          <ul className="grid gap-2">
            {split.map(([label, amount, real], index) => (
              <li key={`${index}-${label}`} className="flex items-center justify-between gap-3 rounded-xl border border-black/10 px-3 py-2">
                <span className="min-w-0">
                  <span className="block break-words text-sm font-bold">{label}</span>
                  <span className="block text-xs text-[var(--text-muted)]">
                    {real ? (ar ? "متخصمة من صافي الربح" : "Taken off the net profit") : ar ? "مش متخصمة من صافي الربح" : "Not taken off the net profit"}
                  </span>
                </span>
                <span className="min-w-0 text-end font-black tabular-nums [overflow-wrap:anywhere]">{money(amount, locale)}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card
        title={ar ? "بنود كل مرتجع" : "What every return costs"}
        hint={ar ? "أي تغيير هنا بيتطبق على المرتجعات الجديدة بس. بنود شركة الشحن بتتجمع في رقم رجوع واحد." : "Changes apply to new returns only. Courier items are added up into one return charge."}
      >
        <div className="grid gap-2">
          <div className="flex min-h-14 items-center gap-3 rounded-[1.25rem] border border-[var(--border-subtle)] bg-[var(--surface-canvas)] px-4 py-2">
            <span className="min-w-0 flex-1">
              <span className="block text-base font-bold">{ar ? "الشحن رايح" : "Delivery out"}</span>
              <span className="block text-sm text-[var(--text-muted)]">
                {ar ? "تلقائي: اللي شركة الشحن خدته في الأوردر نفسه. بتغيّره من الأوردر." : "Automatic: what the courier took for that order. Change it on the order."}
              </span>
            </span>
            <Lock size={18} aria-hidden="true" className="shrink-0 text-[var(--text-muted)]" />
          </div>
          {items.map((item) => (
            <Fold
              key={item.id}
              title={ar ? item.nameAr : item.nameEn}
              hint={`${amountText(item.amount)} · ${item.paidToCourier ? (ar ? "لشركة الشحن" : "to the courier") : ar ? "محسوبة هنا بس" : "counted here only"}`}
            >
              <div className="grid gap-4">
                <ReturnItemForm locale={locale} item={item} />
                <DeleteReturnItem locale={locale} item={item} />
              </div>
            </Fold>
          ))}
          <Fold title={ar ? "+ بند جديد" : "+ New item"}>
            <ReturnItemForm locale={locale} />
          </Fold>
        </div>
      </Card>

      {report.rows.length > 0 && (
        <section className="grid gap-2" aria-label={ar ? "المرتجعات" : "Returns"}>
          <h2 className="text-base font-bold">{ar ? "المرتجعات" : "Returns"}</h2>
          {report.rows.map((row) => {
            const name = row.customerName || row.description;
            const title = [name ? isolate(name) : ar ? "بيعة من غير اسم" : "Unnamed sale", row.orderNumber].filter(Boolean).join(" · ");
            return (
              <Fold
                key={row.id}
                title={title}
                hint={[day(row.returnedOn, locale), ...(row.partial ? [ar ? "جزء من الأوردر" : "Part of the order"] : [])].join(" · ")}
                badge={<span className="max-w-[45%] text-end text-sm font-black tabular-nums text-[#8f3620] [overflow-wrap:anywhere]">{money(row.total, locale)}</span>}
              >
                <div className="grid gap-3">
                  <ReturnBreakdown locale={locale} row={row} />
                  {row.source === "order" && (
                    <Link
                      href={`/${locale}/admin/orders?q=${encodeURIComponent(row.orderNumber ?? "")}` as Route}
                      className="inline-flex min-h-11 w-fit items-center rounded-full border border-black/15 px-5 text-sm font-bold hover:bg-[var(--surface-canvas)]"
                    >
                      {ar ? "افتح الأوردر" : "Open the order"}
                    </Link>
                  )}
                </div>
              </Fold>
            );
          })}
        </section>
      )}
      <Pager locale={locale} page={page} total={report.count} size={pageSize} href={href} />
    </>
  );
}
