import type { Route } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/admin/ui";
import { day, fromMinor, isolate, money } from "@/features/money/format";
import { OnceForm, PendingButton } from "@/features/workshop/once-form";
import type { Locale } from "@/lib/i18n";
import { editWorkAction, removeWorkAction } from "./actions";
import { WorkshopTabs } from "./nav";
import type { WorkRow } from "./types";

/** A new one-off key each time the form is drawn. */
export function SubmissionKey() {
  return <input type="hidden" name="key" value={crypto.randomUUID()} />;
}

export const primary =
  "flex min-h-12 items-center justify-center gap-2 rounded-full bg-[#073b36] px-5 text-base font-bold text-white hover:bg-[#0e7468]";
export const secondary =
  "flex min-h-11 w-fit items-center justify-center gap-2 rounded-full border border-[#073b36]/30 bg-white px-5 text-sm font-bold text-[#073b36] hover:bg-[#f0f5f3]";
export const danger =
  "flex min-h-11 items-center justify-center gap-2 rounded-full border border-[#a6432b]/40 bg-white px-5 text-sm font-bold text-[#8f3620] hover:bg-rose-50";
export const field = "h-12 w-full min-w-0 border border-black/15 bg-white px-3 text-base";
export const panel = "min-w-0 rounded-xs border border-black/10 bg-white p-4";

/** The frame every workshop screen shares: heading, the screen bar and what the last save did. */
export function WorkshopShell({
  locale,
  title,
  hint,
  admin,
  query,
  action,
  children,
}: {
  locale: Locale;
  title: string;
  hint?: string;
  admin: boolean;
  query: { done?: string; error?: string };
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <main className="min-w-0">
      <div className="mx-auto grid max-w-[1100px] grid-cols-[minmax(0,1fr)] gap-4 px-4 py-5 lg:px-8">
        <PageHeader title={title} hint={hint}>{action}</PageHeader>
        {admin && <WorkshopTabs locale={locale} />}
        {query.error && (
          <p role="alert" className="rounded-xs border border-rose-300 bg-rose-50 p-4 text-sm font-semibold text-rose-900">
            {query.error}
          </p>
        )}
        {query.done && (
          <p role="status" className="rounded-xs border border-emerald-300 bg-emerald-50 p-4 text-sm font-semibold text-emerald-900">
            {query.done}
          </p>
        )}
        {children}
      </div>
    </main>
  );
}

export function Stat({ label, value, hint, strong = false }: { label: string; value: string; hint?: string; strong?: boolean }) {
  return (
    <div className={strong ? "min-w-0 rounded-2xl bg-[#073b36] p-4 text-white" : panel}>
      <p className={`text-sm font-bold ${strong ? "opacity-85" : "text-[var(--text-muted)]"}`}>{label}</p>
      <p className="mt-1 break-words text-2xl font-black tabular-nums md:text-3xl">{value}</p>
      {hint && <p className={`mt-1 text-xs leading-5 ${strong ? "opacity-85" : "text-[var(--text-muted)]"}`}>{hint}</p>}
    </div>
  );
}

/** What is still owed, or what was paid ahead. */
export function Balance({ amount, locale }: { amount: number; locale: Locale }) {
  const ar = locale === "ar";
  if (amount === 0) return <span className="text-sm font-bold text-[var(--text-muted)]">{ar ? "خالص" : "Settled"}</span>;
  return (
    <span className={`text-sm font-black tabular-nums ${amount < 0 ? "text-[#8f3620]" : "text-[#0e7468]"}`}>
      {amount > 0 ? (ar ? "ليه " : "Owed ") : ar ? "واخد زيادة " : "Paid ahead "}
      {money(Math.abs(amount), locale)}
    </span>
  );
}

/** A second tap before something is taken out of the records. */
export function Confirm({
  label,
  question,
  action,
  hidden,
}: {
  label: string;
  question: string;
  action: (data: FormData) => Promise<void>;
  hidden: Record<string, string | number>;
}) {
  return (
    <details className="min-w-0">
      <summary className="inline-flex min-h-11 cursor-pointer items-center text-sm font-bold text-[#8f3620] underline">{label}</summary>
      <OnceForm action={action} className="flex flex-wrap items-center gap-2 pt-2">
        {Object.entries(hidden).map(([name, value]) => (
          <input key={name} type="hidden" name={name} value={value} />
        ))}
        <PendingButton className={danger}>{question}</PendingButton>
      </OnceForm>
    </details>
  );
}

const kinds = {
  bonus: ["Bonus", "مكافأة"],
  deduction: ["Deduction", "خصم"],
} as const;

/** Lines of the work list. Admins can correct or cancel each one. */
export function WorkList({ rows, locale, back, showWorker }: { rows: WorkRow[]; locale: Locale; back: string; showWorker: boolean }) {
  const ar = locale === "ar";
  if (!rows.length) {
    return (
      <p className="rounded-xs border border-dashed border-black/15 bg-white p-8 text-center text-sm text-[var(--text-muted)]">
        {ar ? "مفيش شغل متسجل هنا." : "No work is recorded here."}
      </p>
    );
  }
  return (
    <ul className="grid gap-2">
      {rows.map((row) => {
        const what = row.kind === "piece" ? ((ar ? row.jobAr : row.jobEn) ?? "") : kinds[row.kind][ar ? 1 : 0];
        const piece = (ar ? row.labelAr : row.labelEn) ?? "";
        return (
          <li key={row.id} className={panel}>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 break-words">
                <p className="text-sm font-bold">
                  {showWorker && (
                    <Link href={`/${locale}/admin/workshop/team/${row.workerId}` as Route} className="underline">{isolate(row.worker)}</Link>
                  )}
                  {showWorker && " · "}
                  {what}
                  {piece && <span className="font-medium"> — {isolate(piece)}</span>}
                </p>
                <p className="mt-0.5 text-sm text-[var(--text-muted)]">
                  {day(row.doneOn, locale)}
                  {row.kind === "piece" && ` · ${row.quantity} × ${money(row.rate, locale)}`}
                  {row.source && (
                    <>
                      {" · "}
                      <Link href={`/${locale}/admin/workshop/job/${row.source}/${row.ref}` as Route} className="font-semibold underline">
                        {row.number ? <bdi dir="ltr">{row.number}</bdi> : ar ? "بيع خارجي" : "Outside sale"}
                      </Link>
                    </>
                  )}
                </p>
                {row.note && <p className="mt-1 border-s-4 border-amber-400 ps-3 text-sm">{isolate(row.note)}</p>}
              </div>
              <p className={`shrink-0 text-base font-black tabular-nums ${row.amount < 0 ? "text-[#8f3620]" : ""}`}>
                {money(row.amount, locale)}
              </p>
            </div>
            <div className="mt-1 flex flex-wrap items-start gap-x-5">
              <details className="min-w-0">
                <summary className="inline-flex min-h-11 cursor-pointer items-center text-sm font-bold underline">{ar ? "تعديل" : "Change"}</summary>
                <OnceForm action={editWorkAction} className="flex flex-wrap items-end gap-2 pt-2">
                  <input type="hidden" name="locale" value={locale} />
                  <input type="hidden" name="back" value={back} />
                  <input type="hidden" name="id" value={row.id} />
                  {row.kind === "piece" ? (
                    <label className="grid w-24 gap-1 text-xs font-bold">
                      {ar ? "عدد القطع" : "Pieces"}
                      <input name="quantity" type="number" inputMode="numeric" min="1" max="1000" required defaultValue={row.quantity} className={field} />
                    </label>
                  ) : (
                    <input type="hidden" name="quantity" value="1" />
                  )}
                  <label className="grid w-32 gap-1 text-xs font-bold">
                    {row.kind === "piece" ? (ar ? "سعر القطعة" : "Per piece") : ar ? "المبلغ" : "Amount"}
                    <input name="rate" type="text" inputMode="decimal" autoComplete="off" required defaultValue={fromMinor(row.rate)} className={field} />
                  </label>
                  <PendingButton className={secondary}>{ar ? "احفظ" : "Save"}</PendingButton>
                </OnceForm>
              </details>
              <Confirm
                label={ar ? "إلغاء" : "Cancel entry"}
                question={ar ? "أيوه، الغي السطر ده" : "Yes, cancel this entry"}
                action={removeWorkAction}
                hidden={{ locale, back, id: row.id }}
              />
            </div>
          </li>
        );
      })}
    </ul>
  );
}
