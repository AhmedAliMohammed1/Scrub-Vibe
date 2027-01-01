import type { Metadata, Route } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Check, PackageCheck, Scissors, TriangleAlert, Wrench } from "lucide-react";
import { Fold } from "@/components/admin/ui";
import { accountName, accounts, day, isolate } from "@/features/money/format";
import { fixAction, inspectAction, madeAction, saveShopSettingsAction, useStockAction } from "@/features/workshop/actions";
import { pieceProblems, problemName, reasonName } from "@/features/workshop/labels";
import { OnceForm, PendingButton } from "@/features/workshop/once-form";
import type { Returned, ToMake, WorkshopBoard } from "@/features/workshop/types";
import { WorkerPicker } from "@/features/workers/picker";
import type { WorkOptions } from "@/features/workers/types";
import { WorkshopShell } from "@/features/workers/ui";
import { isLocale, type Locale } from "@/lib/i18n";
import { requireRoles } from "@/server/auth/roles";

export const metadata: Metadata = {
  title: "Workshop | Scrub Vibe Admin",
  robots: { index: false, follow: false },
};

const primary =
  "flex min-h-12 items-center justify-center gap-2 rounded-full bg-[#073b36] px-5 text-base font-bold text-white hover:bg-[#0e7468]";
const secondary =
  "flex min-h-12 items-center justify-center gap-2 rounded-full border border-[#073b36]/30 bg-white px-5 text-base font-bold text-[#073b36] hover:bg-[#f0f5f3]";
const field = "h-12 w-full min-w-0 border border-black/15 bg-white px-3 text-base";

const tabs = ["make", "check", "problems"] as const;
type Tab = (typeof tabs)[number];

export default async function WorkshopPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ tab?: string; done?: string; error?: string }>;
}) {
  const [{ locale }, query] = await Promise.all([params, searchParams]);
  if (!isLocale(locale)) notFound();
  const { supabase, roles } = await requireRoles(["support", "warehouse", "admin", "super_admin"]);
  const elevated = roles.includes("admin") || roles.includes("super_admin");
  const { data, error } = await supabase.rpc("workshop_board");
  if (error || !data) throw new Error("The workshop list could not be loaded.");
  const board = data as unknown as WorkshopBoard;
  const { data: choices, error: choicesError } = await supabase.rpc("workshop_options", {
    p_variants: board.toMake.map((item) => item.variantId),
  });
  if (choicesError || !choices) throw new Error("The workshop list could not be loaded.");
  const options = choices as unknown as WorkOptions;
  const ar = locale === "ar";
  const tab: Tab = tabs.find((item) => item === query.tab) ?? "make";
  const pieces = (rows: { quantity: number }[]) => rows.reduce((sum, row) => sum + row.quantity, 0);
  const names: Record<Tab, [string, number]> = {
    make: [ar ? "للتصنيع" : "To make", pieces(board.toMake)],
    check: [ar ? "رجع ومحتاج فحص" : "Came back", pieces(board.waiting)],
    problems: [ar ? "فيه مشكلة" : "With a problem", pieces(board.problems)],
  };

  return (
    <WorkshopShell
      locale={locale}
      title={ar ? "الورشة" : "Workshop"}
      hint={ar ? "اللي مطلوب يتصنع، واللي رجع ومحتاج فحص." : "What has to be made, and what came back to be checked."}
      admin={elevated}
      query={query}
    >
        {elevated && options.workers.length === 0 && (
          <Link href={`/${locale}/admin/workshop/team` as Route} className="flex min-h-12 items-center rounded-xs border border-amber-300 bg-amber-50 px-4 py-2 text-sm font-bold text-amber-950 underline">
            {ar ? "ضيف العمال عشان تسجّل مين اشتغل وتتحسب أجرتهم" : "Add your workers to record who made each piece and work out their pay"}
          </Link>
        )}

        <nav aria-label={ar ? "أقسام الورشة" : "Workshop sections"} className="grid grid-cols-3 gap-2">
          {tabs.map((key) => {
            const [name, total] = names[key];
            const active = key === tab;
            return (
              <Link
                key={key}
                href={`/${locale}/admin/workshop${key === "make" ? "" : `?tab=${key}`}` as Route}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-16 flex-col items-center justify-center rounded-xs border px-2 text-center ${active ? "border-[#073b36] bg-[#073b36] text-white" : "border-[var(--border-subtle)] bg-white"}`}
              >
                <strong className="text-2xl leading-none">{total}</strong>
                <span className="mt-1 text-xs font-bold leading-4">{name}</span>
              </Link>
            );
          })}
        </nav>

        <div className="grid gap-3">
          {tab === "make" && board.toMake.map((item) => <MakeCard key={item.variantId} item={item} locale={locale} money={elevated} options={options} />)}
          {tab === "check" && board.waiting.map((item) => <CheckCard key={item.id} item={item} locale={locale} />)}
          {tab === "problems" && board.problems.map((item) => <ProblemCard key={item.id} item={item} locale={locale} />)}
          {((tab === "make" && !board.toMake.length) || (tab === "check" && !board.waiting.length) || (tab === "problems" && !board.problems.length)) && (
            <p className="rounded-xs border border-dashed border-black/15 bg-white p-10 text-center text-base text-neutral-500">
              {tab === "make"
                ? ar ? "مفيش حاجة مستنية تتصنع." : "Nothing is waiting to be made."
                : tab === "check"
                  ? ar ? "مفيش مرتجعات مستنية فحص." : "No returns are waiting to be checked."
                  : ar ? "مفيش قطع عليها مشكلة." : "No pieces have a problem."}
            </p>
          )}
        </div>

        {board.done.length > 0 && (
          <Fold title={ar ? "آخر اللي اتفحص" : "Recently checked"}>
            <ul className="grid gap-2 text-sm">
              {board.done.map((item) => (
                <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-black/5 pb-2 last:border-0">
                  <span className="min-w-0">
                    <strong>{item.quantity} × {isolate(ar ? item.labelAr : item.labelEn)}</strong>
                    <span className="block text-neutral-500">{item.number ?? (ar ? "بيع خارجي" : "Outside sale")} · {day(item.fixedOn ?? item.inspectedOn, locale)}</span>
                  </span>
                  <span className={`rounded-full px-3 py-1 text-xs font-bold ${item.verdict === "good" || item.fixedOn ? "bg-emerald-50 text-emerald-900" : "bg-amber-50 text-amber-900"}`}>
                    {item.verdict === "good"
                      ? ar ? "سليمة، في المخزون" : "Fine, in stock"
                      : item.fixedOn
                        ? ar ? "اتصلحت" : "Fixed"
                        : problemName(item.problem, locale)}
                  </span>
                </li>
              ))}
            </ul>
          </Fold>
        )}

        {elevated && (
          <Fold
            title={ar ? "إعدادات التصنيع" : "Making settings"}
            hint={
              board.settings.madeToOrder
                ? ar ? `بنستقبل طلبات من غير مخزون · ${board.settings.daysMin}–${board.settings.daysMax} أيام` : `Taking orders without stock · ${board.settings.daysMin}–${board.settings.daysMax} days`
                : ar ? "البيع من المخزون بس" : "Selling from stock only"
            }
          >
            <OnceForm action={saveShopSettingsAction} className="grid gap-3">
              <input type="hidden" name="locale" value={locale} />
              <label className="flex min-h-12 items-center gap-3 text-base font-bold">
                <input type="checkbox" name="madeToOrder" defaultChecked={board.settings.madeToOrder} className="size-6 accent-[#073b36]" />
                {ar ? "استقبل الطلب حتى لو مفيش مخزون، ونصنّعه" : "Take the order even without stock, and make it"}
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="grid gap-1 text-sm font-bold">
                  {ar ? "التصنيع من (يوم)" : "Making takes from (days)"}
                  <input name="daysMin" type="number" min="1" max="60" required defaultValue={board.settings.daysMin} className={field} />
                </label>
                <label className="grid gap-1 text-sm font-bold">
                  {ar ? "إلى (يوم)" : "to (days)"}
                  <input name="daysMax" type="number" min="1" max="60" required defaultValue={board.settings.daysMax} className={field} />
                </label>
              </div>
              <PendingButton className={primary}>{ar ? "احفظ" : "Save"}</PendingButton>
            </OnceForm>
          </Fold>
        )}
    </WorkshopShell>
  );
}

function MakeCard({ item, locale, money, options }: { item: ToMake; locale: Locale; money: boolean; options: WorkOptions }) {
  const ar = locale === "ar";
  const fromStock = Math.min(item.free, item.quantity);
  return (
    <article className="grid gap-3 rounded-xs border border-black/10 bg-white p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-lg font-bold">{isolate(ar ? item.labelAr : item.labelEn)}</h2>
          <ul className="mt-1 grid gap-0.5 text-sm text-neutral-600">
            {item.lines.map((line, index) => (
              <li key={`${line.ref}-${index}`}>
                {line.source === "order" ? (
                  <Link href={`/${locale}/admin/orders?q=${line.number}` as Route} className="font-semibold underline" dir="ltr">
                    {line.number}
                  </Link>
                ) : (
                  <span className="font-semibold">{ar ? "بيع خارجي" : "Outside sale"}</span>
                )}{" "}
                · {isolate(line.customer)} · × {line.quantity} ·{" "}
                <Link href={`/${locale}/admin/workshop/job/${line.source}/${line.ref}` as Route} className="underline">
                  {ar ? "العمال" : "Workers"}
                </Link>
              </li>
            ))}
          </ul>
        </div>
        <span className="shrink-0 text-center">
          <strong className="block font-serif text-4xl leading-none text-[#073b36]">{item.quantity}</strong>
          <span className="text-xs font-bold text-neutral-500">{ar ? "مطلوب" : "needed"}</span>
        </span>
      </div>

      {fromStock > 0 && (
        <OnceForm action={useStockAction} className="grid">
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="variantId" value={item.variantId} />
          <PendingButton className={secondary}>
            <PackageCheck size={18} aria-hidden="true" />
            {ar ? `موجود ${item.free} في المخزون — خد ${fromStock}` : `${item.free} in stock — use ${fromStock}`}
          </PendingButton>
        </OnceForm>
      )}

      <OnceForm action={madeAction} className="grid gap-3">
        <input type="hidden" name="locale" value={locale} />
        <input type="hidden" name="variantId" value={item.variantId} />
        <input type="hidden" name="seen" value={item.quantity} />
        {options.workers.length > 0 && options.jobs.length > 0 && (
          <WorkerPicker locale={locale} options={options} productId={options.products[item.variantId] ?? null} />
        )}
        <div className="grid grid-cols-[6rem_1fr] items-end gap-3">
          <label className="grid gap-1 text-sm font-bold">
            {ar ? "اتعمل كام؟" : "How many made?"}
            <input name="quantity" type="number" min="1" max="500" required inputMode="numeric" defaultValue={item.quantity} className={`${field} text-center`} />
          </label>
          <PendingButton className={primary}>
            <Scissors size={18} aria-hidden="true" />
            {ar ? "اتصنعت" : "Made"}
          </PendingButton>
        </div>
        {money && (
          <details className="rounded-xs border border-black/10 px-3">
            <summary className="flex min-h-11 cursor-pointer items-center text-sm font-bold">
              {ar ? "دفعت خامات أو ورشة بره؟ سجّلها في الحسابات" : "Paid for materials or an outside workshop? Record it"}
            </summary>
            <p className="pb-2 text-xs leading-5 text-neutral-600">
              {ar
                ? "المبلغ ده بيبقى تكلفة القطع دي. أجرة العمال متتكتبش هنا؛ بتتحسب لوحدها."
                : "This becomes the cost of these pieces. Do not type workers' pay here; it is counted by itself."}
            </p>
            <div className="grid gap-3 pb-3 sm:grid-cols-2">
              <label className="grid gap-1 text-sm font-bold">
                {ar ? "المبلغ كله (ج.م)" : "Total paid (EGP)"}
                <input name="paid" type="text" inputMode="decimal" autoComplete="off" className={field} />
              </label>
              <label className="grid gap-1 text-sm font-bold">
                {ar ? "دفعت منين؟" : "Paid from"}
                <select name="account" defaultValue="cash" className={field}>
                  {accounts.map((account) => (
                    <option key={account} value={account}>{accountName(account, locale)}</option>
                  ))}
                </select>
              </label>
            </div>
          </details>
        )}
      </OnceForm>
    </article>
  );
}

function source(item: Returned, locale: Locale) {
  const ar = locale === "ar";
  return [
    item.number ?? (item.saleId ? (ar ? "بيع خارجي" : "Outside sale") : null),
    item.customer && isolate(item.customer),
    reasonName(item.reason, locale),
    item.wasDelivered === true && (ar ? "بعد الاستلام" : "after delivery"),
  ]
    .filter(Boolean)
    .join(" · ");
}

function CheckCard({ item, locale }: { item: Returned; locale: Locale }) {
  const ar = locale === "ar";
  return (
    <article className="grid gap-3 rounded-xs border border-black/10 bg-white p-4">
      <div>
        <h2 className="text-lg font-bold">{item.quantity} × {isolate(ar ? item.labelAr : item.labelEn)}</h2>
        <p className="text-sm text-neutral-600">{source(item, locale)}</p>
        {item.note && <p className="mt-1 border-s-4 border-amber-400 ps-3 text-sm font-semibold">{item.note}</p>}
      </div>
      <OnceForm action={inspectAction} className="grid">
        <input type="hidden" name="locale" value={locale} />
        <input type="hidden" name="id" value={item.id} />
        <input type="hidden" name="quantity" value={item.quantity} />
        <PendingButton className={primary} name="verdict" value="good">
          <Check size={18} aria-hidden="true" />
          {ar ? "سليمة — رجّعها للمخزون" : "Fine — back to stock"}
        </PendingButton>
      </OnceForm>
      <details className="rounded-xs border border-amber-300 bg-amber-50 px-3">
        <summary className="flex min-h-12 cursor-pointer items-center gap-2 text-sm font-bold text-amber-900">
          <TriangleAlert size={18} aria-hidden="true" />
          {ar ? "فيها مشكلة" : "There is a problem"}
        </summary>
        <OnceForm action={inspectAction} className="grid gap-3 pb-3">
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="id" value={item.id} />
          <input type="hidden" name="quantity" value={item.quantity} />
          <fieldset>
            <legend className="text-sm font-bold">{ar ? "المشكلة إيه؟" : "What is wrong?"}</legend>
            <div className="mt-1 flex flex-wrap gap-2">
              {Object.keys(pieceProblems).map((code) => (
                <label
                  key={code}
                  className="flex min-h-11 cursor-pointer items-center rounded-full border border-black/15 bg-white px-4 text-sm font-semibold has-[:checked]:border-[#073b36] has-[:checked]:bg-[#073b36] has-[:checked]:text-white has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[#0e7468]"
                >
                  <input type="radio" name="problem" value={code} required className="sr-only" />
                  {problemName(code, locale)}
                </label>
              ))}
            </div>
          </fieldset>
          {item.quantity > 1 && (
            <label className="grid gap-1 text-sm font-bold">
              {ar ? "كام قطعة فيها المشكلة؟ (الباقي يرجع للمخزون)" : "How many have the problem? (the rest go back to stock)"}
              <input name="bad" type="number" min="1" max={item.quantity} required defaultValue={item.quantity} className={field} />
            </label>
          )}
          <label className="grid gap-1 text-sm font-bold">
            {ar ? "ملاحظة (اختياري)" : "Note (optional)"}
            <input name="note" maxLength={500} className={field} />
          </label>
          <PendingButton className={secondary} name="verdict" value="problem">
            {ar ? "سجّل المشكلة" : "Record the problem"}
          </PendingButton>
        </OnceForm>
      </details>
    </article>
  );
}

function ProblemCard({ item, locale }: { item: Returned; locale: Locale }) {
  const ar = locale === "ar";
  return (
    <article className="grid gap-3 rounded-xs border border-black/10 bg-white p-4">
      <div>
        <h2 className="text-lg font-bold">{item.quantity} × {isolate(ar ? item.labelAr : item.labelEn)}</h2>
        <p className="text-sm text-neutral-600">{source(item, locale)}</p>
        <p className="mt-1 inline-flex rounded-full bg-amber-50 px-3 py-1 text-sm font-bold text-amber-900">
          {problemName(item.problem ?? null, locale)}
        </p>
        {item.note && <p className="mt-2 border-s-4 border-amber-400 ps-3 text-sm font-semibold">{item.note}</p>}
      </div>
      <OnceForm action={fixAction} className="grid">
        <input type="hidden" name="locale" value={locale} />
        <input type="hidden" name="id" value={item.id} />
        <PendingButton className={secondary}>
          <Wrench size={18} aria-hidden="true" />
          {ar ? "اتصلحت — رجّعها للمخزون" : "Fixed — back to stock"}
        </PendingButton>
      </OnceForm>
    </article>
  );
}
