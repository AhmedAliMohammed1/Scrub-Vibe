import type { Metadata, Route } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, Calculator, Download } from "lucide-react";
import { PageHeader } from "@/components/admin/ui";
import { loadLookups, unwrap } from "@/features/money/data";
import { EntryForm, type EntryGroup, VoidEntry } from "@/features/money/forms";
import { accountName, accounts, day, isolate, kindName, money, type MoneyAccount } from "@/features/money/format";
import { resolvePeriod } from "@/features/money/period";
import type { LedgerRow, Paged } from "@/features/money/types";
import { Card, chip, Pager, PeriodPicker, StartNotice } from "@/features/money/ui";
import { isLocale } from "@/lib/i18n";

export const metadata: Metadata = {
  title: "Money in and out | Scrub Vibe Admin",
  robots: { index: false, follow: false },
};

const pageSize = 100;

export default async function MoneyEntriesPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ period?: string; from?: string; to?: string; account?: string; page?: string; do?: string }>;
}) {
  const [{ locale }, query] = await Promise.all([params, searchParams]);
  if (!isLocale(locale)) notFound();
  const { supabase, lookups } = await loadLookups();
  const period = resolvePeriod(query, lookups.today, lookups.startDate);
  const account = accounts.includes(query.account as MoneyAccount) ? (query.account as MoneyAccount) : undefined;
  const page = Math.max(1, Math.trunc(Number(query.page)) || 1);
  const group: EntryGroup = query.do === "in" || query.do === "move" || query.do === "count" ? query.do : "out";
  const ledger = unwrap<Paged<LedgerRow>>(
    await supabase.rpc("money_ledger", { p_from: period.from, p_to: period.to, p_account: account, p_limit: pageSize, p_offset: (page - 1) * pageSize }),
  );
  const ar = locale === "ar";
  const base = `/${locale}/admin/money/entries`;
  const periodQuery: Record<string, string> = { period: period.name, ...(period.name === "custom" ? { from: period.from, to: period.to } : {}) };
  const filtered: Record<string, string> = { ...periodQuery, ...(account ? { account } : {}) };
  const groups = [
    ["out", ar ? "صرفت فلوس" : "Money out", ArrowUpRight],
    ["in", ar ? "دخلت فلوس" : "Money in", ArrowDownLeft],
    ["move", ar ? "حوّلت فلوس" : "Moved money", ArrowLeftRight],
    ["count", ar ? "عدّيت الفلوس" : "Counted money", Calculator],
  ] as const;

  return (
    <>
      <PageHeader title={ar ? "داخل وخارج" : "Money in and out"} hint={ar ? "فلوس البيع بتتسجل لوحدها. هنا المصاريف والتحويلات." : "Sale money is recorded by itself. Record expenses and moves here."}>
        <a href={`/api/admin/money/export?type=ledger&from=${period.from}&to=${period.to}&locale=${locale}${account ? `&account=${account}` : ""}`} className="inline-flex min-h-11 items-center gap-2 rounded-full border border-black/15 bg-white px-5 text-sm font-bold">
          <Download size={16} aria-hidden="true" />
          {ar ? "حمّل إكسيل" : "Download for Excel"}
        </a>
      </PageHeader>

      <StartNotice locale={locale} today={lookups.today} startDate={lookups.startDate} />

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {groups.map(([value, label, Icon]) => (
          <Link
            key={value}
            href={`${base}?${new URLSearchParams({ ...filtered, do: value })}` as Route}
            aria-current={group === value ? "true" : undefined}
            className={`flex min-h-14 items-center justify-center gap-2 rounded-2xl px-3 text-sm font-bold ${group === value ? "bg-[#073b36] text-white" : "border border-black/15 bg-white"}`}
          >
            <Icon size={18} aria-hidden="true" />
            {label}
          </Link>
        ))}
      </div>

      <Card
        hint={
          group === "out"
            ? ar ? "أجرة العمال بالقطعة بتتدفع من الورشة ← العمال، مش من هنا، عشان ماتتحسبش مرتين." : "Pay piece workers from Workshop → Workers, not here, so it is not counted twice."
            : group === "move"
            ? ar ? "لما شركة الشحن تسلّمك فلوسك: من «عند شركة الشحن» إلى «كاش» أو البنك." : "When the courier hands over your money: from “With the courier” to cash or the bank."
            : group === "count"
              ? ar ? "عدّ الفلوس اللي معاك فعلاً واكتبها، والنظام يسجّل الفرق." : "Count what you really have and the difference is recorded."
              : undefined
        }
      >
        <EntryForm key={group} locale={locale} group={group} lookups={lookups} />
      </Card>

      <PeriodPicker locale={locale} path={base} period={period} keep={account ? { account } : {}} />
      <div className="flex gap-2 overflow-x-auto py-1">
        <Link href={`${base}?${new URLSearchParams(periodQuery)}` as Route} className={chip(!account)} aria-current={!account ? "true" : undefined}>
          {ar ? "كل الأماكن" : "Everywhere"}
        </Link>
        {accounts.map((value) => (
          <Link key={value} href={`${base}?${new URLSearchParams({ ...periodQuery, account: value })}` as Route} className={chip(account === value)} aria-current={account === value ? "true" : undefined}>
            {accountName(value, locale)} · {money(lookups.balances[value] ?? 0, locale)}
          </Link>
        ))}
      </div>

      {ledger.rows.length === 0 ? (
        <p className="rounded-xl border border-dashed border-black/20 bg-white p-6 text-center text-sm text-[var(--text-muted)]">
          {ar ? "مفيش حركة في الفترة دي." : "No movements in this period."}
        </p>
      ) : (
        <ul className="min-w-0 divide-y divide-black/5 rounded-xs border border-[var(--border-subtle)] bg-white">
          {ledger.rows.map((row, index) => {
            const detail = [
              (ar ? row.categoryAr : row.categoryEn) ?? undefined,
              row.partner ? isolate(row.partner) : undefined,
              row.worker ? isolate(row.worker) : undefined,
              row.note ? isolate(row.note) : undefined,
            ].filter(Boolean).join(" · ");
            return (
              <li key={`${row.entryId ?? row.ref}-${row.kind}-${row.account}-${index}`} className="px-4 py-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-bold">{kindName(row.kind, locale)}{detail && <span className="font-medium"> — {detail}</span>}</p>
                    <p className="text-xs text-[var(--text-muted)]">{day(row.date, locale)} · {accountName(row.account, locale)}</p>
                  </div>
                  <p dir="ltr" className={`shrink-0 text-base font-black tabular-nums ${row.amount < 0 ? "text-[#8f3620]" : "text-[#0e7468]"}`}>
                    {row.amount < 0 ? "−" : "+"}{money(Math.abs(row.amount), locale)}
                  </p>
                </div>
                {row.entryId !== null && <VoidEntry locale={locale} entryId={row.entryId} transfer={row.kind === "transfer"} />}
              </li>
            );
          })}
        </ul>
      )}
      <Pager locale={locale} page={page} total={ledger.total} size={pageSize} href={(next) => `${base}?${new URLSearchParams({ ...filtered, do: group, page: String(next) })}`} />
    </>
  );
}
