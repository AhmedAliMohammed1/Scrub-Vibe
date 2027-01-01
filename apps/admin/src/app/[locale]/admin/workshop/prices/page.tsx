import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Fold } from "@/components/admin/ui";
import { requireMoneyAccess, unwrap } from "@/features/money/data";
import { fromMinor, isolate, money } from "@/features/money/format";
import { deleteJobAction, saveJobAction, saveRateAction } from "@/features/workers/actions";
import type { Prices } from "@/features/workers/types";
import { Confirm, field, panel, primary, secondary, WorkshopShell } from "@/features/workers/ui";
import { OnceForm, PendingButton } from "@/features/workshop/once-form";
import { isLocale } from "@/lib/i18n";

export const metadata: Metadata = {
  title: "Piece prices | Scrub Vibe Admin",
  robots: { index: false, follow: false },
};

export default async function PiecePricesPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ done?: string; error?: string }>;
}) {
  const [{ locale }, query] = await Promise.all([params, searchParams]);
  if (!isLocale(locale)) notFound();
  const { supabase } = await requireMoneyAccess();
  const { jobs, workers, products, rates } = unwrap<Prices>(await supabase.rpc("workshop_prices"));
  const ar = locale === "ar";
  const here = `/${locale}/admin/workshop/prices`;
  const jobName = (id: number) => {
    const job = jobs.find((item) => item.id === id);
    return (ar ? job?.nameAr : job?.nameEn) ?? "";
  };

  return (
    <WorkshopShell
      locale={locale}
      title={ar ? "أسعار القطعة" : "Piece prices"}
      hint={
        ar
          ? "العامل بياخد كام على القطعة. تغيير السعر مبيغيرش الشغل اللي اتسجل قبل كده."
          : "What a worker is paid per piece. Changing a price does not change work already recorded."
      }
      admin
      query={query}
    >
      <section className="grid gap-2">
        <h2 className="text-lg font-bold">{ar ? "الشغلانات وسعرها العادي" : "Kinds of work and their usual price"}</h2>
        {jobs.map((job) => (
          <div key={job.id} className={`${panel} grid gap-2`}>
          <OnceForm action={saveJobAction} className="grid gap-3 sm:grid-cols-[1fr_1fr_8rem_auto] sm:items-end">
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="back" value={here} />
            <input type="hidden" name="id" value={job.id} />
            <input type="hidden" name="hasActive" value="1" />
            <label className="grid min-w-0 gap-1 text-sm font-bold">
              {ar ? "الاسم بالعربي" : "Arabic name"}
              <input name="nameAr" dir="rtl" maxLength={60} autoComplete="off" defaultValue={job.nameAr} className={field} />
            </label>
            <label className="grid min-w-0 gap-1 text-sm font-bold">
              {ar ? "الاسم بالإنجليزي" : "English name"}
              <input name="nameEn" dir="ltr" maxLength={60} autoComplete="off" defaultValue={job.nameEn} className={field} />
            </label>
            <label className="grid min-w-0 gap-1 text-sm font-bold">
              {ar ? "للقطعة (ج.م)" : "Per piece (EGP)"}
              <input name="rate" type="text" inputMode="decimal" autoComplete="off" placeholder="0" defaultValue={job.rate ? fromMinor(job.rate) : ""} className={`${field} tabular-nums`} />
            </label>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="flex min-h-11 items-center gap-2 text-sm font-bold">
                <input type="checkbox" name="active" defaultChecked={job.active} className="size-6 accent-[#073b36]" />
                {ar ? "شغّالة" : "In use"}
              </label>
              <PendingButton className={`${secondary} h-12`}>{ar ? "احفظ" : "Save"}</PendingButton>
            </div>
          </OnceForm>
          {/* Only a kind of work with nothing recorded on it can be deleted. */}
          {job.used === false && (
            <Confirm
              label={ar ? `امسح ${isolate(job.nameAr)}` : `Delete ${isolate(job.nameEn)}`}
              question={
                rates.some((rate) => rate.jobId === job.id)
                  ? ar ? "أيوه، امسحها بأسعارها الخاصة" : "Yes, delete it and its special prices"
                  : ar ? "أيوه، امسحها" : "Yes, delete it"
              }
              action={deleteJobAction}
              hidden={{ locale, back: here, id: job.id }}
            />
          )}
          {job.used && (
            <p className="text-xs text-[var(--text-muted)]">
              {ar ? "متسجل عليها شغل، فمينفعش تتمسح. شيل علامة «شغّالة» واحفظ لو مش عايزها." : "Work is recorded on it, so it cannot be deleted. Untick “In use” and save to switch it off."}
            </p>
          )}
          </div>
        ))}
        <Fold title={ar ? "+ شغلانة جديدة" : "+ New kind of work"} hint={ar ? "تطريز، طباعة، زراير…" : "Embroidery, printing, buttons…"}>
          <OnceForm action={saveJobAction} className="grid gap-3 sm:grid-cols-3">
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="back" value={here} />
            <label className="grid min-w-0 gap-1 text-sm font-bold">
              {ar ? "الاسم بالعربي" : "Arabic name"}
              <input name="nameAr" dir="rtl" maxLength={60} autoComplete="off" required={ar} className={field} />
            </label>
            <label className="grid min-w-0 gap-1 text-sm font-bold">
              {ar ? "الاسم بالإنجليزي (اختياري)" : "English name"}
              <input name="nameEn" dir="ltr" maxLength={60} autoComplete="off" required={!ar} className={field} />
            </label>
            <label className="grid min-w-0 gap-1 text-sm font-bold">
              {ar ? "للقطعة (ج.م)" : "Per piece (EGP)"}
              <input name="rate" type="text" inputMode="decimal" autoComplete="off" className={`${field} tabular-nums`} />
            </label>
            <PendingButton className={`${primary} sm:col-span-3`}>{ar ? "ضيف" : "Add"}</PendingButton>
          </OnceForm>
        </Fold>
      </section>

      <section className="grid gap-2">
        <h2 className="text-lg font-bold">{ar ? "أسعار خاصة" : "Special prices"}</h2>
        <p className="text-sm text-[var(--text-muted)]">
          {ar
            ? "أدق سعر هو اللي بيتحسب: العامل على المنتج ده، وبعدين العامل، وبعدين المنتج، وبعدين السعر العادي."
            : "The most exact price is used: this worker on this product, then this worker, then this product, then the usual price."}
        </p>
        {rates.length > 0 && (
          <ul className="grid gap-2">
            {rates.map((rate) => (
              <li key={rate.id} className={`${panel} flex flex-wrap items-center justify-between gap-x-4 gap-y-1`}>
                <span className="min-w-0 break-words text-sm">
                  <strong>{jobName(rate.jobId)}</strong>
                  {" · "}
                  {rate.worker ? isolate(rate.worker) : ar ? "أي عامل" : "Any worker"}
                  {" · "}
                  {rate.productId ? isolate((ar ? rate.productAr : rate.productEn) ?? "") : ar ? "أي منتج" : "Any product"}
                </span>
                <span className="text-base font-black tabular-nums">{money(rate.rate, locale)}</span>
                <Confirm
                  label={ar ? "شيل" : "Remove"}
                  question={ar ? "أيوه، شيل السعر" : "Yes, remove this price"}
                  action={saveRateAction}
                  hidden={{ locale, back: here, job: rate.jobId, worker: rate.workerId ?? "", product: rate.productId ?? "", rate: "" }}
                />
              </li>
            ))}
          </ul>
        )}
        {jobs.some((job) => job.active) && (
        <OnceForm action={saveRateAction} className={`${panel} grid gap-3 sm:grid-cols-2`}>
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="back" value={here} />
          <label className="grid min-w-0 gap-1 text-sm font-bold">
            {ar ? "الشغلانة" : "Work"}
            <select name="job" required className={field}>
              {jobs.filter((job) => job.active).map((job) => (
                <option key={job.id} value={job.id}>{ar ? job.nameAr : job.nameEn}</option>
              ))}
            </select>
          </label>
          <label className="grid min-w-0 gap-1 text-sm font-bold">
            {ar ? "العامل" : "Worker"}
            <select name="worker" defaultValue="" className={field}>
              <option value="">{ar ? "أي عامل" : "Any worker"}</option>
              {workers.map((worker) => (
                <option key={worker.id} value={worker.id}>{worker.name}</option>
              ))}
            </select>
          </label>
          <label className="grid min-w-0 gap-1 text-sm font-bold">
            {ar ? "المنتج" : "Product"}
            <select name="product" defaultValue="" className={field}>
              <option value="">{ar ? "أي منتج" : "Any product"}</option>
              {products.map((product) => (
                <option key={product.id} value={product.id}>{ar ? product.ar : product.en}</option>
              ))}
            </select>
          </label>
          <label className="grid min-w-0 gap-1 text-sm font-bold">
            {ar ? "للقطعة (ج.م)" : "Per piece (EGP)"}
            <input name="rate" type="text" inputMode="decimal" autoComplete="off" required className={`${field} tabular-nums`} />
          </label>
          <p className="text-xs text-[var(--text-muted)] sm:col-span-2">
            {ar ? "اختار عامل أو منتج، أو الاتنين." : "Choose a worker, a product, or both."}
          </p>
          <PendingButton className={`${primary} sm:col-span-2`}>{ar ? "احفظ السعر" : "Save the price"}</PendingButton>
        </OnceForm>
        )}
      </section>
    </WorkshopShell>
  );
}
