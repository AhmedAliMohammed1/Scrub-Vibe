import type { Metadata, Route } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle } from "lucide-react";
import { Fold } from "@/components/admin/ui";
import { day, isolate, money } from "@/features/money/format";
import { assignWorkAction, removeWorkAction } from "@/features/workers/actions";
import { AssignFields } from "@/features/workers/picker";
import type { JobDetail, WorkOptions } from "@/features/workers/types";
import { Confirm, panel, primary, SubmissionKey, WorkshopShell } from "@/features/workers/ui";
import { OnceForm, PendingButton } from "@/features/workshop/once-form";
import { isLocale } from "@/lib/i18n";
import { requireRoles } from "@/server/auth/roles";

export const metadata: Metadata = {
  title: "Who worked on it | Scrub Vibe Admin",
  robots: { index: false, follow: false },
};

const moneyLines: [key: string, en: string, ar: string][] = [
  ["sales", "Pieces price", "سعر القطع"],
  ["delivery", "Delivery paid by the customer", "الشحن اللي دفعه العميل"],
  ["goods_cost", "Cost of the pieces (materials)", "تكلفة القطع (الخامات)"],
  ["courier", "Courier", "شركة الشحن"],
  ["returns", "Returns and cancellations", "مرتجعات وإلغاءات"],
  ["return_fees", "Return delivery charge", "مصاريف رجوع الشحنة"],
  ["damaged", "Pieces that came back with a problem", "قطع رجعت فيها مشكلة"],
  ["workers", "Workers' pay", "أجرة العمال"],
];

export default async function OrderWorkPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; source: string; ref: string }>;
  searchParams: Promise<{ done?: string; error?: string }>;
}) {
  const [{ locale, source, ref }, query] = await Promise.all([params, searchParams]);
  if (!isLocale(locale) || (source !== "order" && source !== "sale") || !/^[0-9a-f-]{1,40}$/i.test(ref)) notFound();
  const { supabase, roles } = await requireRoles(["support", "warehouse", "admin", "super_admin"]);
  const { data, error } = await supabase.rpc("workshop_job", { p_source: source, p_ref: ref });
  if (error?.message.includes("NOT_FOUND")) notFound();
  if (error || !data) throw new Error("The order's work could not be loaded.");
  const job = data as unknown as JobDetail;
  const variants = job.lines.flatMap((line) => (line.variantId === null ? [] : [line.variantId]));
  const { data: choices, error: choicesError } = await supabase.rpc("workshop_options", { p_variants: variants });
  if (choicesError || !choices) throw new Error("The order's work could not be loaded.");
  const options = choices as unknown as WorkOptions;
  const ar = locale === "ar";
  const elevated = roles.some((role) => role === "admin" || role === "super_admin");
  const base = `/${locale}/admin/workshop`;
  const here = `${base}/job/${source}/${ref}`;
  const title = job.number ?? (ar ? "بيع خارجي" : "Outside sale");
  const pieceTotal = job.lines.reduce((sum, line) => sum + line.quantity, 0);
  const label = (item: { labelAr: string | null; labelEn: string | null }) => (ar ? item.labelAr : item.labelEn) ?? "";
  // With one line, everything belongs to it. Work whose piece was since edited out is still listed.
  const workOn = (line: JobDetail["lines"][number]) =>
    job.lines.length === 1 ? job.work : job.work.filter((work) => work.variantId === line.variantId);
  const shown = new Set(job.lines.flatMap((line) => workOn(line).map((work) => work.id)));
  const others = job.work.filter((work) => !shown.has(work.id));
  const workList = (items: JobDetail["work"]) => (
    <ul className="divide-y divide-black/5">
      {items.map((work) => (
        <li key={work.id} className="flex flex-wrap items-center justify-between gap-x-4 py-2">
          <span className="min-w-0 break-words text-sm">
            <strong>
              {elevated ? (
                <Link href={`${base}/team/${work.workerId}` as Route} className="underline">{isolate(work.worker)}</Link>
              ) : isolate(work.worker)}
            </strong>
            {" · "}
            {(ar ? work.jobAr : work.jobEn) ?? ""} · {ar ? `${work.quantity} قطعة` : `${work.quantity} pcs`} · {day(work.doneOn, locale)}
            {work.note && <span className="block text-[var(--text-muted)]">{isolate(work.note)}</span>}
          </span>
          {work.amount !== null && work.rate !== null && (
            <span className="text-sm font-black tabular-nums">
              {work.quantity} × {money(work.rate, locale)} = {money(work.amount, locale)}
            </span>
          )}
          {work.canRemove && (
            <Confirm
              label={ar ? "شيل" : "Remove"}
              question={ar ? "أيوه، شيله" : "Yes, remove it"}
              action={removeWorkAction}
              hidden={{ locale, back: here, id: work.id }}
            />
          )}
        </li>
      ))}
    </ul>
  );
  const orderLink =
    source === "order"
      ? `/${locale}/admin/orders?q=${encodeURIComponent(job.number ?? "")}`
      : elevated
        ? `/${locale}/admin/money/sales?period=all`
        : null;

  return (
    <WorkshopShell
      locale={locale}
      title={ar ? `مين اشتغل في ${title}` : `Who worked on ${title}`}
      hint={[job.customer ? isolate(job.customer) : null, day(job.date, locale), ar ? `${pieceTotal} قطعة` : `${pieceTotal} pcs`].filter(Boolean).join(" · ")}
      admin={elevated}
      query={query}
    >
      <div className="flex flex-wrap gap-x-5 text-sm">
        <Link href={base as Route} className="inline-flex min-h-11 items-center font-bold underline">{ar ? "رجوع للورشة" : "Back to the workshop"}</Link>
        {orderLink && (
          <Link href={orderLink as Route} className="inline-flex min-h-11 items-center font-bold underline">
            {source === "order" ? (ar ? "افتح الأوردر" : "Open the order") : ar ? "افتح المبيعات" : "Open sales"}
          </Link>
        )}
      </div>

      {options.workers.length === 0 && (
        <p className="rounded-xs border border-amber-300 bg-amber-50 p-4 text-sm font-bold text-amber-950">
          {elevated ? (
            <Link href={`${base}/team` as Route} className="underline">{ar ? "ضيف العمال الأول" : "Add your workers first"}</Link>
          ) : ar ? "المدير لازم يضيف العمال الأول." : "An admin has to add the workers first."}
        </p>
      )}

      {job.lines.map((line) => {
        const done = workOn(line);
        const productId = line.variantId === null ? null : (options.products[line.variantId] ?? null);
        return (
          <section key={line.variantId ?? "sale"} className={`${panel} grid gap-3`}>
            <h2 className="break-words text-base font-bold">
              {line.quantity} × {line.variantId === null ? (label(line) || (ar ? "قطع البيعة" : "Pieces of this sale")) : isolate(label(line))}
            </h2>
            {done.length === 0 ? (
              <p className="text-sm text-[var(--text-muted)]">{ar ? "لسه مفيش حد متسجل عليها." : "Nobody is recorded on this yet."}</p>
            ) : (
              workList(done)
            )}
            {options.workers.length > 0 && options.jobs.length > 0 && (
              <Fold title={ar ? "+ ضيف عامل" : "+ Add a worker"} open={done.length === 0 && job.lines.length === 1}>
                <OnceForm action={assignWorkAction} className="grid gap-3">
                  <input type="hidden" name="locale" value={locale} />
                  <input type="hidden" name="back" value={here} />
                  <input type="hidden" name="source" value={source} />
                  <input type="hidden" name="ref" value={ref} />
                  <input type="hidden" name="variant" value={line.variantId ?? ""} />
                  <SubmissionKey />
                  <AssignFields locale={locale} options={options} productId={productId} quantity={line.quantity} />
                  <PendingButton className={primary}>{ar ? "سجّل" : "Record"}</PendingButton>
                </OnceForm>
              </Fold>
            )}
          </section>
        );
      })}

      {others.length > 0 && (
        <section className={`${panel} grid gap-2`}>
          <h2 className="text-base font-bold">{ar ? "شغل تاني على الأوردر" : "Other work on this order"}</h2>
          {workList(others)}
        </section>
      )}

      {job.money && (
        <section className={`${panel} grid gap-2`} aria-labelledby="calculation">
          <h2 id="calculation" className="text-lg font-bold">{ar ? "الحسبة بالتفصيل" : "The calculation in detail"}</h2>
          {!job.money.counted && (
            <p className="rounded-xs bg-amber-50 p-3 text-sm font-semibold text-amber-950">
              {job.status === "cancelled"
                ? ar ? "الأوردر ملغي. دي الفلوس اللي اتحسبت عليه." : "This order was cancelled. These are the amounts counted on it."
                : ar ? "العميل لسه ما استلمش، فالأرقام دي المتوقعة ولسه مش داخلة في الربح." : "The customer has not received it yet, so these are expected figures and not in the profit."}
            </p>
          )}
          {job.money.missingCost && (
            <p className="flex items-center gap-2 rounded-xs bg-amber-50 p-3 text-sm font-semibold text-amber-950">
              <AlertTriangle size={18} aria-hidden="true" className="shrink-0" />
              {ar ? "تكلفة القطع ناقصة، فالربح أعلى من الحقيقة." : "The cost of the pieces is missing, so the profit looks higher than it is."}
            </p>
          )}
          <table className="w-full text-sm">
            <tbody>
              {moneyLines
                .filter(([key]) => (job.money?.lines[key] ?? 0) !== 0 || key === "workers")
                .map(([key, en, arabic]) => {
                  const amount = job.money?.lines[key] ?? 0;
                  return (
                    <tr key={key} className="border-b border-black/5">
                      <th scope="row" className="py-2 text-start font-medium">
                        {ar ? arabic : en}
                        {key === "courier" && job.money?.courierEstimated && (ar ? " (تقديري)" : " (estimate)")}
                      </th>
                      <td className={`py-2 text-end font-bold tabular-nums ${amount < 0 ? "text-[#8f3620]" : ""}`}>{money(amount, locale)}</td>
                    </tr>
                  );
                })}
              <tr>
                <th scope="row" className="pt-3 text-start text-base font-black">
                  {job.money.profit < 0 ? (ar ? "الخسارة" : "Loss") : ar ? "الربح" : "Profit"}
                </th>
                <td className={`pt-3 text-end text-base font-black tabular-nums ${job.money.profit < 0 ? "text-[#8f3620]" : "text-[#0e7468]"}`}>
                  {money(Math.abs(job.money.profit), locale)}
                </td>
              </tr>
            </tbody>
          </table>
          <p className="text-xs leading-5 text-[var(--text-muted)]">
            {ar
              ? "أجرة العمال بتتطرح لوحدها هنا. خلّي تكلفة المنتج خامات بس، عشان الأجرة ماتتحسبش مرتين."
              : "Workers' pay is taken off here by itself. Keep the product cost to materials only, so pay is not counted twice."}
          </p>
        </section>
      )}
    </WorkshopShell>
  );
}
