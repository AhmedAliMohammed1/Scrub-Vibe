import type { Metadata, Route } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Download } from "lucide-react";
import { Fold, PageHeader } from "@/components/admin/ui";
import { loadLookups, loadStockOptions, unwrap } from "@/features/money/data";
import { OrderMoneyForm, SaleActions, SaleForm } from "@/features/money/forms";
import { channelName, day, isolate, money } from "@/features/money/format";
import { resolvePeriod } from "@/features/money/period";
import { ReturnBreakdown } from "@/features/money/return-breakdown";
import type { Paged, ReturnItem, ReturnRow, SaleRow } from "@/features/money/types";
import type { Summary } from "@/features/workers/types";
import { chip, Pager, PeriodPicker, StartNotice } from "@/features/money/ui";
import { isLocale } from "@/lib/i18n";

export const metadata: Metadata = {
  title: "Sales | Scrub Vibe Admin",
  robots: { index: false, follow: false },
};

const pageSize = 50;

const statusNames: Record<SaleRow["status"], [string, string, string]> = {
  pending: ["Waiting", "مستنية", "bg-amber-100 text-amber-950"],
  delivered: ["Received", "العميل استلم", "bg-emerald-100 text-emerald-950"],
  returned: ["Returned", "مرتجع", "bg-red-100 text-red-950"],
  cancelled: ["Cancelled", "ملغي", "bg-stone-200 text-stone-900"],
};

export default async function MoneySalesPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ period?: string; from?: string; to?: string; view?: string; page?: string; add?: string }>;
}) {
  const [{ locale }, query] = await Promise.all([params, searchParams]);
  if (!isLocale(locale)) notFound();
  const { supabase, lookups } = await loadLookups();
  const period = resolvePeriod(query, lookups.today, lookups.startDate);
  const view = query.view === "pending" ? "pending" : "period";
  const page = Math.max(1, Math.trunc(Number(query.page)) || 1);
  const [list, stock] = await Promise.all([
    supabase
      .rpc("money_sales_list", { p_from: period.from, p_to: period.to, p_view: view, p_limit: pageSize, p_offset: (page - 1) * pageSize })
      .then((result) => unwrap<Paged<SaleRow>>(result)),
    loadStockOptions(supabase),
  ]);
  const { data: summaries } = await supabase.rpc("workshop_summaries", {
    p_orders: list.rows.filter((row) => row.source === "order").map((row) => row.id),
    p_sales: list.rows.filter((row) => row.source === "sale").map((row) => Number(row.id)),
  });
  const worked = new Map(((summaries ?? []) as unknown as Summary[]).map((item) => [`${item.source}-${item.ref}`, item]));
  const [returns, returnItems] = await Promise.all([
    supabase
      .rpc("money_returns_for", {
        p_orders: list.rows.filter((row) => row.source === "order").map((row) => row.id),
        p_sales: list.rows.filter((row) => row.source === "sale").map((row) => Number(row.id)),
      })
      .then((result) => unwrap<ReturnRow[]>(result)),
    supabase.rpc("money_return_item_list").then((result) => unwrap<ReturnItem[]>(result)),
  ]);
  const cameBack = new Map(returns.map((item) => [`${item.source}-${item.ref}`, item]));
  const ar = locale === "ar";
  const base = `/${locale}/admin/money/sales`;
  const periodQuery: Record<string, string> = { period: period.name, ...(period.name === "custom" ? { from: period.from, to: period.to } : {}) };
  const href = (next: number) => `${base}?${new URLSearchParams({ ...periodQuery, ...(view === "pending" ? { view } : {}), page: String(next) })}`;

  return (
    <>
      <PageHeader title={ar ? "المبيعات" : "Sales"} hint={ar ? "أوردرات الموقع بتيجي لوحدها. اللي من بره سجّله هنا." : "Website orders appear by themselves. Record the others here."}>
        <a href={`/api/admin/money/export?type=sales&from=${period.from}&to=${period.to}&locale=${locale}`} className="inline-flex min-h-11 items-center gap-2 rounded-full border border-black/15 bg-white px-5 text-sm font-bold">
          <Download size={16} aria-hidden="true" />
          {ar ? "حمّل إكسيل" : "Download for Excel"}
        </a>
      </PageHeader>

      <StartNotice locale={locale} today={lookups.today} startDate={lookups.startDate} />

      <Fold title={ar ? "+ سجّل بيعة من بره الموقع" : "+ Record a sale made outside the website"} hint={ar ? "إنستجرام، واتساب، بيع مباشر…" : "Instagram, WhatsApp, in person…"} open={query.add === "1"}>
        <SaleForm locale={locale} today={lookups.today} stock={stock} madeToOrder={lookups.madeToOrder} />
      </Fold>

      <div className="flex flex-wrap gap-2">
        <Link href={`${base}?${new URLSearchParams(periodQuery)}` as Route} className={chip(view === "period")} aria-current={view === "period" ? "true" : undefined}>
          {ar ? "مبيعات الفترة" : "Sales in a period"}
        </Link>
        <Link href={`${base}?view=pending` as Route} className={chip(view === "pending")} aria-current={view === "pending" ? "true" : undefined}>
          {ar ? "المستنية بس" : "Waiting only"}
        </Link>
      </div>
      {view === "period" && <PeriodPicker locale={locale} path={base} period={period} />}

      {list.rows.length === 0 ? (
        <p className="rounded-xl border border-dashed border-black/20 bg-white p-6 text-center text-sm text-[var(--text-muted)]">
          {view === "pending" ? (ar ? "مفيش حاجة مستنية." : "Nothing is waiting.") : ar ? "مفيش مبيعات في الفترة دي." : "No sales in this period."}
        </p>
      ) : (
        <div className="grid gap-2">
          {list.rows.map((row) => {
            const [en, arName, tone] = statusNames[row.status];
            const picked = row.items.map((item) =>
              `${isolate(ar ? item.labelAr : item.labelEn)} × ${item.quantity}${item.toMake && row.status === "pending" ? (ar ? ` (يتصنع ${item.toMake})` : ` (${item.toMake} to make)`) : ""}`);
            const title = row.source === "order" ? `${isolate(row.customer_name ?? "")} · ${row.order_number}` : row.customer_name || row.description ? isolate((row.customer_name || row.description)!) : picked.join("، ") || (ar ? "بيعة من غير اسم" : "Unnamed sale");
            const waiting = row.status === "pending";
            const work = worked.get(`${row.source}-${row.id}`);
            const returned = cameBack.get(`${row.source}-${row.id}`);
            const figures: [string, number | null][] = [
              [ar ? "سعر القطع" : "Pieces price", row.price_minor],
              [ar ? "الشحن على العميل" : "Delivery paid", row.shipping_charged_minor],
              [ar ? "التكلفة" : "Cost", row.cost_minor],
              [row.courier_estimated ? (ar ? "شركة الشحن (تقديري)" : "Courier (estimate)") : ar ? "شركة الشحن" : "Courier", row.courier_fee_minor],
              ...(work?.pay ? [[ar ? "أجرة العمال" : "Workers' pay", work.pay] as [string, number]] : []),
              ...(row.deposit_minor ? [[ar ? "عربون / مقدم" : "Paid ahead", row.deposit_minor] as [string, number]] : []),
              ...(row.return_fee_minor ? [[ar ? "رجوع الشحنة" : "Return charge", row.return_fee_minor] as [string, number]] : []),
              ...(row.refunded_minor ? [[ar ? "رجع للعميل" : "Given back", row.refunded_minor] as [string, number]] : []),
            ];
            return (
              <Fold
                key={`${row.source}-${row.id}`}
                title={title}
                hint={[channelName(row.channel, locale), day(row.delivered_on ?? row.closed_on ?? row.sold_on, locale), ar ? `${row.pieces} قطعة` : `${row.pieces} pcs`, money(row.price_minor + row.shipping_charged_minor, locale)].join(" · ")}
                badge={
                  <span className="flex shrink-0 flex-col items-end gap-1">
                    <span className={`rounded-full px-2 py-1 text-xs font-bold ${tone}`}>{ar ? arName : en}</span>
                    {!waiting && (
                      <span className={`text-sm font-black tabular-nums ${row.profit < 0 ? "text-[#8f3620]" : "text-[#0e7468]"}`}>
                        {row.profit < 0 ? (ar ? "خسارة " : "loss ") : ar ? "ربح " : "profit "}
                        {money(Math.abs(row.profit), locale)}
                      </span>
                    )}
                    {row.cost_minor === null && <span className="text-xs font-bold text-amber-800">{ar ? "التكلفة ناقصة" : "No cost"}</span>}
                  </span>
                }
              >
                <div className="grid gap-4">
                  <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
                    {figures.map(([label, amount]) => (
                      <div key={label}>
                        <dt className="text-xs text-[var(--text-muted)]">{label}</dt>
                        <dd className="font-bold tabular-nums">{amount === null ? "—" : money(amount, locale)}</dd>
                      </div>
                    ))}
                  </dl>
                  {returned && (
                    <div className="rounded-xl border border-[#a6432b]/30 bg-red-50/60 px-3 py-2">
                      <ReturnBreakdown locale={locale} row={returned} />
                    </div>
                  )}
                  {picked.length > 0 && (
                    <div className="text-sm">
                      <p className="text-xs text-[var(--text-muted)]">{ar ? "القطع من المخزون" : "Pieces from stock"}</p>
                      <ul className="font-bold">
                        {picked.map((line) => (
                          <li key={line}>{line}</li>
                        ))}
                      </ul>
                      {row.status === "returned" && !row.restocked && row.delivered_on && (
                        <p className="text-[#8f3620]">{ar ? "رجعت تالفة ومرجعتش للمخزون." : "Came back damaged, not put back in stock."}</p>
                      )}
                    </div>
                  )}
                  <div className="flex flex-wrap items-center gap-x-4 text-sm">
                    {work && (
                      <p>
                        <span className="text-[var(--text-muted)]">{ar ? "اشتغل فيها: " : "Worked on by: "}</span>
                        <strong>{isolate(work.workers)}</strong>
                      </p>
                    )}
                    <Link href={`/${locale}/admin/workshop/job/${row.source}/${row.id}` as Route} className="inline-flex min-h-11 items-center font-bold underline">
                      {ar ? "العمال والحسبة بالتفصيل" : "Workers and full calculation"}
                    </Link>
                  </div>
                  {(row.description || row.note) && (
                    <p className="text-sm text-[var(--text-muted)]">{[row.description, row.note].filter(Boolean).map((text) => isolate(text as string)).join(" · ")}</p>
                  )}
                  {row.source === "order" ? (
                    <>
                      <Link href={`/${locale}/admin/orders?q=${encodeURIComponent(row.order_number ?? "")}` as Route} className="inline-flex min-h-11 w-fit items-center rounded-full border border-black/15 px-5 text-sm font-bold">
                        {ar ? "افتح الأوردر" : "Open the order"}
                      </Link>
                      <OrderMoneyForm locale={locale} row={row} />
                    </>
                  ) : (
                    <>
                      <SaleActions locale={locale} row={row} today={lookups.today} returnItems={returnItems} />
                      <details className="rounded-xl border border-black/10 px-3">
                        <summary className="flex min-h-11 cursor-pointer items-center text-sm font-bold">{ar ? "تعديل البيانات" : "Edit the details"}</summary>
                        <div className="py-3">
                          <SaleForm locale={locale} today={lookups.today} stock={stock} sale={row} madeToOrder={lookups.madeToOrder} />
                        </div>
                      </details>
                    </>
                  )}
                </div>
              </Fold>
            );
          })}
        </div>
      )}
      <Pager locale={locale} page={page} total={list.total} size={pageSize} href={href} />
    </>
  );
}
