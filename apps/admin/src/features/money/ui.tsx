import type { Route } from "next";
import Link from "next/link";
import type { Locale } from "@/lib/i18n";
import { day } from "./format";
import type { Period, PeriodName } from "./period";

export const chip = (active: boolean) =>
  `inline-flex min-h-11 shrink-0 items-center rounded-full px-4 text-sm font-bold ${active ? "bg-[#073b36] text-white" : "border border-black/15 bg-white"}`;

/** A white card with a heading, the building block of the money screens. */
export function Card({ title, hint, children, className = "" }: { title?: string; hint?: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={`min-w-0 rounded-xs border border-[var(--border-subtle)] bg-white p-4 md:p-5 ${className}`}>
      {title && <h2 className="text-base font-bold">{title}</h2>}
      {hint && <p className="mt-1 text-sm leading-6 text-[var(--text-muted)]">{hint}</p>}
      <div className={title ? "mt-3" : ""}>{children}</div>
    </section>
  );
}

/** Quick periods plus two date boxes, all kept in the address so it can be bookmarked. */
export function PeriodPicker({
  locale,
  path,
  period,
  keep = {},
}: {
  locale: Locale;
  path: string;
  period: Period;
  keep?: Record<string, string>;
}) {
  const ar = locale === "ar";
  const names: [PeriodName, string][] = [
    ["month", ar ? "الشهر ده" : "This month"],
    ["last", ar ? "الشهر اللي فات" : "Last month"],
    ["year", ar ? "السنة دي" : "This year"],
    ["all", ar ? "من الأول" : "All time"],
  ];
  const link = (name: PeriodName) => `${path}?${new URLSearchParams({ ...keep, period: name }).toString()}`;
  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap gap-2">
        {names.map(([name, label]) => (
          <Link key={name} href={link(name) as Route} aria-current={period.name === name ? "true" : undefined} className={chip(period.name === name)}>
            {label}
          </Link>
        ))}
        <details className="min-w-0" open={period.name === "custom"}>
          <summary className={`${chip(period.name === "custom")} cursor-pointer list-none [&::-webkit-details-marker]:hidden`}>
            {ar ? "تاريخ تاني" : "Other dates"}
          </summary>
          <form action={path} className="mt-2 flex flex-wrap items-end gap-2">
            {Object.entries(keep).map(([name, value]) => (
              <input key={name} type="hidden" name={name} value={value} />
            ))}
            <input type="hidden" name="period" value="custom" />
            <label className="text-sm font-bold">
              {ar ? "من" : "From"}
              <input type="date" name="from" required defaultValue={period.from} className="mt-1 block h-11 border border-black/15 bg-white px-3 text-base" />
            </label>
            <label className="text-sm font-bold">
              {ar ? "إلى" : "To"}
              <input type="date" name="to" required defaultValue={period.to} className="mt-1 block h-11 border border-black/15 bg-white px-3 text-base" />
            </label>
            <button type="submit" className="min-h-11 rounded-full bg-[#073b36] px-5 text-sm font-bold text-white">
              {ar ? "اعرض" : "Show"}
            </button>
          </form>
        </details>
      </div>
      <p className="text-sm text-[var(--text-muted)]">
        {ar ? `من ${day(period.from, locale)} إلى ${day(period.to, locale)}` : `${day(period.from, locale)} to ${day(period.to, locale)}`}
      </p>
    </div>
  );
}

export function StartNotice({ locale, today, startDate }: { locale: Locale; today: string; startDate: string }) {
  if (today >= startDate) return null;
  const ar = locale === "ar";
  return (
    <p role="status" className="rounded-xl border border-[#0e7468]/30 bg-[#0e7468]/10 px-4 py-3 text-sm font-semibold leading-6">
      {ar ? `الحسابات بتبدأ من ${day(startDate, locale)}. ` : `The accounts start on ${day(startDate, locale)}. `}
      <Link href={`/${locale}/admin/money/settings` as Route} className="underline">
        {ar ? "غيّر تاريخ البداية" : "Change the start date"}
      </Link>
    </p>
  );
}

export function Pager({ locale, page, total, size, href }: { locale: Locale; page: number; total: number; size: number; href: (page: number) => string }) {
  const pages = Math.max(1, Math.ceil(total / size));
  if (pages <= 1) return null;
  const ar = locale === "ar";
  return (
    <nav className="flex items-center justify-between gap-3" aria-label={ar ? "الصفحات" : "Pages"}>
      {page > 1 ? <Link href={href(page - 1) as Route} className={chip(false)}>{ar ? "السابق" : "Previous"}</Link> : <span />}
      <span className="text-sm text-[var(--text-muted)]">{ar ? `صفحة ${page} من ${pages}` : `Page ${page} of ${pages}`}</span>
      {page < pages ? <Link href={href(page + 1) as Route} className={chip(false)}>{ar ? "التالي" : "Next"}</Link> : <span />}
    </nav>
  );
}
