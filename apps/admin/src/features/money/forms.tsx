"use client";

import { useCallback, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import type { Locale } from "@/lib/i18n";
import { useKeptForm } from "@/lib/use-kept-form";
import {
  addEntryAction,
  deleteSaleAction,
  saleStatusAction,
  saveCategoryAction,
  saveOrderMoneyAction,
  savePartnerAction,
  saveSaleAction,
  saveStartDateAction,
  voidEntryAction,
} from "./actions";
import { accountName, accounts, channelName, channels, fromMinor, money, toMinor, type MoneyAccount } from "./format";
import { idle, type Category, type Lookups, type MoneyState, type Partner, type ProductPreset, type SaleRow } from "./types";

const inputClass =
  "mt-1 h-12 w-full min-w-0 border border-black/15 bg-white px-3 text-base outline-none focus:border-[#0e7468] focus:ring-2 focus:ring-[#0e7468]/30";
const buttonClass =
  "inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-[#073b36] px-6 text-sm font-bold text-white disabled:opacity-50";
const quietButtonClass =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-black/15 bg-white px-4 text-sm font-bold disabled:opacity-50";
const dangerButtonClass =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-[#a6432b]/40 bg-white px-4 text-sm font-bold text-[#8f3620] disabled:opacity-50";

const t = (locale: Locale, en: string, ar: string) => (locale === "ar" ? ar : en);

/** useKeptForm, and a second save cannot start while the first is still going. */
function useMoneyForm(action: (state: MoneyState, data: FormData) => Promise<MoneyState>) {
  const busy = useRef(false);
  const [state, formAction, pending, keepTyped] = useKeptForm<MoneyState>(async (previous, data) => {
    try {
      return await action(previous, data);
    } finally {
      busy.current = false;
    }
  }, idle);
  const ref = useCallback(
    (form: HTMLFormElement | null) => {
      if (!form) return;
      // Two clicks can land before the button is disabled; only the first one may save.
      const once = (event: Event) => {
        if (busy.current) event.preventDefault();
        else busy.current = true;
      };
      form.addEventListener("submit", once);
      const stop = keepTyped(form);
      return () => {
        form.removeEventListener("submit", once);
        stop?.();
      };
    },
    [keepTyped],
  );
  return [state, formAction, pending, ref] as const;
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block min-w-0 text-sm font-bold">
      {label}
      {children}
      {hint && <span className="mt-1 block text-xs font-normal leading-5 text-[var(--text-muted)]">{hint}</span>}
    </label>
  );
}

function Amount({ name, defaultValue, placeholder, required }: { name: string; defaultValue?: string; placeholder?: string; required?: boolean }) {
  return (
    <input
      name={name}
      type="text"
      inputMode="decimal"
      autoComplete="off"
      required={required}
      defaultValue={defaultValue}
      placeholder={placeholder}
      className={inputClass}
    />
  );
}

/** Where the money is, chosen with one tap. */
function Places({ name, legend, defaultValue, locale }: { name: string; legend: string; defaultValue: MoneyAccount; locale: Locale }) {
  return (
    <fieldset className="min-w-0">
      <legend className="text-sm font-bold">{legend}</legend>
      <div className="mt-1 flex flex-wrap gap-2">
        {accounts.map((account) => (
          <label
            key={account}
            className="flex min-h-11 cursor-pointer items-center gap-2 rounded-full border border-black/15 bg-white px-4 text-sm font-semibold has-[:checked]:border-[#073b36] has-[:checked]:bg-[#073b36] has-[:checked]:text-white has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[#0e7468]"
          >
            <input type="radio" name={name} value={account} defaultChecked={account === defaultValue} className="sr-only" />
            {accountName(account, locale)}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function Result({ state }: { state: MoneyState }) {
  return (
    <p aria-live="polite" className={`min-w-0 text-sm font-semibold ${state.status === "error" ? "text-[#8f3620]" : "text-[#0e7468]"}`}>
      {state.message}
    </p>
  );
}

function Submit({ state, pending, label, className = buttonClass }: { state: MoneyState; pending: boolean; label: string; className?: string }) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <button type="submit" disabled={pending} className={className}>
        {pending && <Loader2 size={16} className="animate-spin" aria-hidden="true" />}
        {label}
      </button>
      <Result state={state} />
    </div>
  );
}

type Preview = { price: string; cost: string; shipping: string; courier: string };

export function SaleForm({
  locale,
  today,
  presets = [],
  sale,
}: {
  locale: Locale;
  today: string;
  presets?: ProductPreset[];
  sale?: SaleRow;
}) {
  const [state, action, pending, keepTyped] = useMoneyForm(saveSaleAction);
  const start: Preview = {
    price: fromMinor(sale?.price_minor),
    cost: fromMinor(sale?.cost_minor),
    shipping: fromMinor(sale?.shipping_charged_minor),
    courier: fromMinor(sale?.courier_fee_minor),
  };
  const [preview, setPreview] = useState<Preview>(start);
  const [saved, setSaved] = useState(state.at);
  // A new sale empties the boxes, so the running total starts again too.
  if (state.at !== saved) {
    setSaved(state.at);
    if (!sale) setPreview(start);
  }

  const read = (form: HTMLFormElement) => {
    const value = (name: string) => (form.elements.namedItem(name) as HTMLInputElement | null)?.value ?? "";
    setPreview({ price: value("price"), cost: value("cost"), shipping: value("shipping"), courier: value("courier") });
  };

  /** Fills price and cost from the product; both stay editable. */
  const choose = (select: HTMLSelectElement) => {
    const product = presets.find((item) => String(item.id) === select.value);
    const form = select.form;
    if (!product || !form) return;
    const box = (name: string) => form.elements.namedItem(name) as HTMLInputElement;
    const pieces = Math.max(1, Number(box("pieces").value) || 1);
    box("price").value = fromMinor(product.priceMinor * pieces);
    if (product.costMinor !== null) box("cost").value = fromMinor(product.costMinor * pieces);
    if (!box("description").value) box("description").value = product.title;
    read(form);
  };

  const price = toMinor(preview.price);
  const cost = toMinor(preview.cost);
  const shipping = toMinor(preview.shipping) ?? 0;
  const courier = preview.courier.trim() ? (toMinor(preview.courier) ?? 0) : shipping;
  const profit = price === null || cost === null ? null : price + shipping - cost - courier;

  return (
    <form ref={keepTyped} action={action} onInput={(event) => read(event.currentTarget)} className="grid gap-4">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="saleId" value={sale?.id ?? ""} />

      {presets.length > 0 && (
        <Field label={t(locale, "Product (fills the price and cost)", "المنتج (بيملا السعر والتكلفة)")}>
          <select className={inputClass} defaultValue="" onChange={(event) => choose(event.currentTarget)}>
            <option value="">{t(locale, "Choose, or type the figures yourself", "اختار، أو اكتب الأرقام بنفسك")}</option>
            {presets.map((product) => (
              <option key={product.id} value={product.id}>
                {product.title} — {money(product.priceMinor, locale)}
              </option>
            ))}
          </select>
        </Field>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t(locale, "Customer name (optional)", "اسم العميل (اختياري)")}>
          <input name="customerName" maxLength={120} defaultValue={sale?.customer_name ?? ""} className={inputClass} />
        </Field>
        <Field label={t(locale, "What was sold (optional)", "إيه اللي اتباع (اختياري)")}>
          <input name="description" maxLength={300} defaultValue={sale?.description ?? ""} className={inputClass} />
        </Field>
        <Field label={t(locale, "Order date", "تاريخ الطلب")}>
          <input name="soldOn" type="date" required defaultValue={sale?.sold_on ?? today} className={inputClass} />
        </Field>
        <Field label={t(locale, "Came from", "جاي منين")}>
          <select name="channel" defaultValue={sale?.channel ?? "instagram"} className={inputClass}>
            {channels.map((channel) => (
              <option key={channel} value={channel}>{channelName(channel, locale)}</option>
            ))}
          </select>
        </Field>
        <Field label={t(locale, "Number of pieces", "عدد القطع")}>
          <input name="pieces" type="number" min="1" max="1000" required defaultValue={sale?.pieces ?? 1} className={inputClass} />
        </Field>
        <Field label={t(locale, "Sale price, all pieces (EGP)", "سعر البيع لكل القطع (ج.م)")}>
          <Amount name="price" required defaultValue={start.price} />
        </Field>
        <Field label={t(locale, "What the pieces cost you (EGP)", "تكلفة القطع عليك (ج.م)")}>
          <Amount name="cost" required defaultValue={start.cost} />
        </Field>
        <Field label={t(locale, "Delivery the customer pays (EGP)", "الشحن اللي العميل بيدفعه (ج.م)")}>
          <Amount name="shipping" defaultValue={start.shipping} placeholder="0" />
        </Field>
        <Field
          label={t(locale, "What the courier takes (EGP)", "اللي شركة الشحن هتاخده (ج.م)")}
          hint={t(locale, "Leave empty if it equals what the customer pays.", "سيبها فاضية لو نفس اللي العميل بيدفعه.")}
        >
          <Amount name="courier" defaultValue={start.courier} />
        </Field>
        <Field label={t(locale, "Deposit already paid (EGP)", "عربون اتدفع (ج.م)")}>
          <Amount name="deposit" defaultValue={sale ? fromMinor(sale.deposit_minor) : ""} placeholder="0" />
        </Field>
      </div>

      <Places name="depositAccount" legend={t(locale, "The deposit went to", "العربون راح فين؟")} defaultValue={sale?.deposit_account ?? "vodafone_cash"} locale={locale} />
      <Places name="collectAccount" legend={t(locale, "The rest will be collected by", "باقي المبلغ هيتحصّل فين؟")} defaultValue={sale?.collect_account ?? "courier"} locale={locale} />

      <details className="rounded-xl border border-black/10 px-3">
        <summary className="flex min-h-11 cursor-pointer items-center text-sm font-bold">{t(locale, "More details", "تفاصيل أكتر")}</summary>
        <div className="grid gap-4 pb-3">
          <Places name="courierPaidFrom" legend={t(locale, "The courier fee is taken from", "مصاريف الشحن بتتخصم من")} defaultValue={sale?.courier_paid_from ?? "courier"} locale={locale} />
          <Field label={t(locale, "Note", "ملاحظة")}>
            <input name="note" maxLength={500} defaultValue={sale?.note ?? ""} className={inputClass} />
          </Field>
        </div>
      </details>

      {!sale && (
        <label className="flex min-h-11 items-center gap-3 text-sm font-bold">
          <input type="checkbox" name="delivered" className="size-5 accent-[#0e7468]" />
          {t(locale, "The customer already received it", "العميل استلم خلاص")}
        </label>
      )}

      <p className="rounded-xl bg-[var(--surface-canvas)] px-4 py-3 text-sm font-bold" aria-live="polite">
        {profit === null
          ? t(locale, "Type the price and cost to see the profit.", "اكتب السعر والتكلفة عشان تشوف الربح.")
          : profit >= 0
            ? t(locale, `Profit on this sale: ${money(profit, locale)}`, `ربحك من البيعة دي: ${money(profit, locale)}`)
            : t(locale, `Loss on this sale: ${money(-profit, locale)}`, `خسارتك في البيعة دي: ${money(-profit, locale)}`)}
      </p>

      <Submit state={state} pending={pending} label={sale ? t(locale, "Save changes", "احفظ التعديل") : t(locale, "Save sale", "سجّل البيعة")} />
    </form>
  );
}

function StatusForm({
  locale,
  row,
  status,
  today,
  label,
  className,
  children,
}: {
  locale: Locale;
  row: SaleRow;
  status: SaleRow["status"];
  today: string;
  label: string;
  className?: string;
  children?: React.ReactNode;
}) {
  const [state, action, pending, keepTyped] = useMoneyForm(saleStatusAction);
  return (
    <form ref={keepTyped} action={action} className="grid gap-3">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="saleId" value={row.id} />
      <input type="hidden" name="status" value={status} />
      {status === "pending" ? (
        <input type="hidden" name="date" value={row.sold_on} />
      ) : (
        <Field label={t(locale, "On what date?", "بتاريخ إيه؟")}>
          <input name="date" type="date" required min={row.sold_on} defaultValue={today} className={inputClass} />
        </Field>
      )}
      {children}
      <Submit state={state} pending={pending} label={label} className={className} />
    </form>
  );
}

function RefundBoxes({ locale, refunded }: { locale: Locale; refunded: number }) {
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t(locale, "Courier charge for bringing it back (EGP)", "مصاريف رجوع الشحنة (ج.م)")}>
          <Amount name="returnFee" placeholder="0" />
        </Field>
        <Field label={t(locale, "Money you gave back to the customer (EGP)", "فلوس رجّعتها للعميل (ج.م)")}>
          <Amount name="refunded" defaultValue={fromMinor(refunded)} placeholder="0" />
        </Field>
      </div>
      <Places name="refundAccount" legend={t(locale, "Given back from", "رجّعتها منين؟")} defaultValue="cash" locale={locale} />
    </>
  );
}

function DeleteSale({ locale, row }: { locale: Locale; row: SaleRow }) {
  const [state, action, pending, guard] = useMoneyForm(deleteSaleAction);
  return (
    <details className="rounded-xl border border-black/10 px-3">
      <summary className="flex min-h-11 cursor-pointer items-center text-sm font-bold">{t(locale, "Typed by mistake", "اتكتبت غلط")}</summary>
      <form ref={guard} action={action} className="grid gap-2 pb-3">
        <input type="hidden" name="locale" value={locale} />
        <input type="hidden" name="saleId" value={row.id} />
        <p className="text-sm text-[var(--text-muted)]">{t(locale, "This removes the sale for good.", "ده هيمسح البيعة نهائي.")}</p>
        <Submit state={state} pending={pending} label={t(locale, "Yes, remove it", "أيوه، امسحها")} className={dangerButtonClass} />
      </form>
    </details>
  );
}

/** What can happen next to a sale made outside the website. */
export function SaleActions({ locale, row, today }: { locale: Locale; row: SaleRow; today: string }) {
  return (
    <div className="grid gap-3">
      {row.status === "pending" && (
        <>
          <StatusForm locale={locale} row={row} status="delivered" today={today} label={t(locale, "Customer received it", "العميل استلم")} />
          <details className="rounded-xl border border-black/10 px-3">
            <summary className="flex min-h-11 cursor-pointer items-center text-sm font-bold">{t(locale, "Came back without being received", "رجعت من غير ما يستلم")}</summary>
            <div className="pb-3">
              <StatusForm locale={locale} row={row} status="returned" today={today} label={t(locale, "Record the return", "سجّل المرتجع")} className={dangerButtonClass}>
                <RefundBoxes locale={locale} refunded={0} />
              </StatusForm>
            </div>
          </details>
          <details className="rounded-xl border border-black/10 px-3">
            <summary className="flex min-h-11 cursor-pointer items-center text-sm font-bold">{t(locale, "Cancelled before sending", "اتلغت قبل الشحن")}</summary>
            <div className="pb-3">
              <StatusForm locale={locale} row={row} status="cancelled" today={today} label={t(locale, "Cancel the sale", "الغِ البيعة")} className={dangerButtonClass}>
                {row.deposit_minor > 0 && (
                  <>
                    <Field label={t(locale, "Deposit you gave back (EGP)", "العربون اللي رجّعته (ج.م)")}>
                      <Amount name="refunded" defaultValue={fromMinor(row.deposit_minor)} />
                    </Field>
                    <Places name="refundAccount" legend={t(locale, "Given back from", "رجّعته منين؟")} defaultValue={row.deposit_account} locale={locale} />
                  </>
                )}
              </StatusForm>
            </div>
          </details>
        </>
      )}
      {row.status === "delivered" && (
        <details className="rounded-xl border border-black/10 px-3">
          <summary className="flex min-h-11 cursor-pointer items-center text-sm font-bold">{t(locale, "The customer returned it", "العميل رجّعها")}</summary>
          <div className="pb-3">
            <StatusForm locale={locale} row={row} status="returned" today={today} label={t(locale, "Record the return", "سجّل المرتجع")} className={dangerButtonClass}>
              <RefundBoxes locale={locale} refunded={row.price_minor + row.shipping_charged_minor} />
            </StatusForm>
          </div>
        </details>
      )}
      {row.status !== "pending" && (
        <StatusForm locale={locale} row={row} status="pending" today={today} label={t(locale, "Undo: still waiting", "تراجع: لسه مستنية")} className={quietButtonClass} />
      )}
      {row.status === "pending" && row.deposit_minor === 0 && <DeleteSale locale={locale} row={row} />}
    </div>
  );
}

/** The figures the website cannot know about one of its orders. */
export function OrderMoneyForm({ locale, row }: { locale: Locale; row: SaleRow }) {
  const [state, action, pending, keepTyped] = useMoneyForm(saveOrderMoneyAction);
  return (
    <form ref={keepTyped} action={action} className="grid gap-4">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="orderId" value={row.id} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t(locale, "Cost of the pieces (EGP)", "تكلفة القطع (ج.م)")} hint={t(locale, "Empty: taken from the product.", "لو فاضية: بتتاخد من المنتج.")}>
          <Amount name="cost" defaultValue={fromMinor(row.cost_minor)} />
        </Field>
        <Field label={t(locale, "What the courier took (EGP)", "اللي شركة الشحن خدته (ج.م)")} hint={t(locale, "Empty: same as the customer paid.", "لو فاضية: نفس اللي العميل دفعه.")}>
          <Amount name="courier" defaultValue={row.courier_estimated ? "" : fromMinor(row.courier_fee_minor)} placeholder={fromMinor(row.courier_fee_minor)} />
        </Field>
        <Field label={t(locale, "Courier charge for bringing it back (EGP)", "مصاريف رجوع الشحنة (ج.م)")}>
          <Amount name="returnFee" defaultValue={row.return_fee_minor ? fromMinor(row.return_fee_minor) : ""} placeholder="0" />
        </Field>
        <Field
          label={t(locale, "Money given back without a return request (EGP)", "فلوس رجّعتها من غير طلب مرتجع (ج.م)")}
          hint={t(locale, "Refunds made on the Returns screen are counted already.", "اللي اترجع من شاشة المرتجعات محسوب لوحده.")}
        >
          <Amount name="refunded" defaultValue={row.refunded_minor ? fromMinor(row.refunded_minor) : ""} placeholder="0" />
        </Field>
      </div>
      <Places name="refundAccount" legend={t(locale, "Given back from", "رجّعتها منين؟")} defaultValue={row.refund_account} locale={locale} />
      <Submit state={state} pending={pending} label={t(locale, "Save figures", "احفظ الأرقام")} />
    </form>
  );
}

export type EntryGroup = "out" | "in" | "move" | "count";

export function EntryForm({ locale, group, lookups }: { locale: Locale; group: EntryGroup; lookups: Lookups }) {
  const [state, action, pending, keepTyped] = useMoneyForm(addEntryAction);
  const kinds: Record<EntryGroup, [value: string, en: string, ar: string][]> = {
    out: [
      ["expense", "An expense (ads, packaging…)", "مصروف (إعلانات، تغليف…)"],
      ["purchase", "Paying for stock (factory, fabric)", "دفع بضاعة (مصنع، قماش)"],
      ["partner_withdrawal", "A partner took money", "شريك سحب فلوس"],
    ],
    in: [
      ["other_income", "Other income", "دخل تاني"],
      ["partner_deposit", "A partner added money", "شريك حط فلوس"],
      ["opening", "Money we already had at the start", "رصيد كان موجود من الأول"],
    ],
    move: [["transfer", "", ""]],
    count: [["adjustment", "", ""]],
  };
  const [kind, setKind] = useState(kinds[group][0]![0]);
  const [saved, setSaved] = useState(state.at);
  // The form empties itself after saving, so the choice goes back to the first one too.
  if (state.at !== saved) {
    setSaved(state.at);
    setKind(kinds[group][0]![0]);
  }
  const needsPartner = kind === "partner_withdrawal" || kind === "partner_deposit";
  const partners = lookups.partners.filter((partner) => partner.active);
  const categories = lookups.categories.filter((category) => category.active);

  return (
    <form ref={keepTyped} action={action} className="grid gap-4">
      <input type="hidden" name="locale" value={locale} />
      {kinds[group].length === 1 && <input type="hidden" name="kind" value={kind} />}

      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label={group === "count" ? t(locale, "What you counted (EGP)", "المبلغ اللي لقيته لما عدّيت (ج.م)") : t(locale, "Amount (EGP)", "المبلغ (ج.م)")}
          hint={group === "count" ? t(locale, "Any difference is recorded as profit or loss.", "أي فرق بيتسجل ربح أو خسارة.") : undefined}
        >
          <Amount name="amount" required />
        </Field>
        <Field label={t(locale, "Date", "التاريخ")}>
          <input name="date" type="date" required defaultValue={lookups.today} className={inputClass} />
        </Field>
        {kinds[group].length > 1 && (
          <Field label={t(locale, "What is it?", "دي فلوس إيه؟")}>
            <select name="kind" defaultValue={kinds[group][0]![0]} onChange={(event) => setKind(event.target.value)} className={inputClass}>
              {kinds[group].map(([value, en, ar]) => (
                <option key={value} value={value}>{t(locale, en, ar)}</option>
              ))}
            </select>
          </Field>
        )}
        {kind === "expense" && (
          <Field label={t(locale, "Spent on", "اتصرفت في إيه؟")}>
            <select name="categoryId" required defaultValue="" className={inputClass}>
              <option value="" disabled>{t(locale, "Choose", "اختار")}</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>{locale === "ar" ? category.nameAr : category.nameEn}</option>
              ))}
            </select>
          </Field>
        )}
        {needsPartner && (
          <Field
            label={t(locale, "Which partner?", "أنهي شريك؟")}
            hint={partners.length ? undefined : t(locale, "Add partners in Settings first.", "ضيف الشركاء من الإعدادات الأول.")}
          >
            <select name="partnerId" required defaultValue="" className={inputClass}>
              <option value="" disabled>{t(locale, "Choose", "اختار")}</option>
              {partners.map((partner) => (
                <option key={partner.id} value={partner.id}>{partner.name}</option>
              ))}
            </select>
          </Field>
        )}
      </div>

      <Places
        name="account"
        legend={
          group === "move" ? t(locale, "From", "من") : group === "in" ? t(locale, "Into", "دخلت فين؟") : group === "out" ? t(locale, "Paid from", "اتدفعت منين؟") : t(locale, "Which place did you count?", "عدّيت أنهي مكان؟")
        }
        defaultValue={group === "move" ? "courier" : "cash"}
        locale={locale}
      />
      {group === "move" && <Places name="toAccount" legend={t(locale, "To", "إلى")} defaultValue="cash" locale={locale} />}

      <Field label={t(locale, "Note (optional)", "ملاحظة (اختياري)")}>
        <input name="note" maxLength={500} className={inputClass} />
      </Field>

      <Submit
        state={state}
        pending={pending}
        label={
          group === "out" ? t(locale, "Record money out", "سجّل الخارج") : group === "in" ? t(locale, "Record money in", "سجّل الداخل") : group === "move" ? t(locale, "Record the move", "سجّل التحويل") : t(locale, "Save the count", "احفظ الجرد")
        }
      />
    </form>
  );
}

export function VoidEntry({ locale, entryId, transfer }: { locale: Locale; entryId: number; transfer: boolean }) {
  const [state, action, pending, guard] = useMoneyForm(voidEntryAction);
  return (
    <details className="text-sm">
      <summary className="inline-flex min-h-11 cursor-pointer items-center font-bold text-[#8f3620]">{t(locale, "Cancel", "إلغاء")}</summary>
      <form ref={guard} action={action} className="grid justify-items-start gap-2 pb-2">
        <input type="hidden" name="locale" value={locale} />
        <input type="hidden" name="entryId" value={entryId} />
        {transfer && <p className="text-[var(--text-muted)]">{t(locale, "Both sides of the move are cancelled.", "هيتلغي الطرفين بتوع التحويل.")}</p>}
        <Submit state={state} pending={pending} label={t(locale, "Yes, cancel it", "أيوه، الغيها")} className={dangerButtonClass} />
      </form>
    </details>
  );
}

export function PartnerForm({ locale, partner }: { locale: Locale; partner?: Partner }) {
  const [state, action, pending, keepTyped] = useMoneyForm(savePartnerAction);
  return (
    <form ref={keepTyped} action={action} className="grid gap-3">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="partnerId" value={partner?.id ?? ""} />
      <div className="grid gap-3 sm:grid-cols-[2fr_1fr]">
        <Field label={t(locale, "Name", "الاسم")}>
          <input name="name" required minLength={2} maxLength={80} defaultValue={partner?.name} className={inputClass} />
        </Field>
        <Field label={t(locale, "Share of profit %", "نسبته من الربح ٪")}>
          <input name="share" type="number" min="0" max="100" step="0.01" required defaultValue={partner ? partner.shareBps / 100 : undefined} className={inputClass} />
        </Field>
      </div>
      {partner && (
        <label className="flex min-h-11 items-center gap-3 text-sm font-bold">
          <input type="checkbox" name="active" defaultChecked={partner.active} className="size-5 accent-[#0e7468]" />
          {t(locale, "Still a partner", "لسه شريك")}
        </label>
      )}
      <Submit state={state} pending={pending} label={partner ? t(locale, "Save", "احفظ") : t(locale, "Add partner", "ضيف شريك")} />
    </form>
  );
}

export function CategoryForm({ locale, category }: { locale: Locale; category?: Category }) {
  const [state, action, pending, keepTyped] = useMoneyForm(saveCategoryAction);
  return (
    <form ref={keepTyped} action={action} className="grid gap-3">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="categoryId" value={category?.id ?? ""} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t(locale, "Name in Arabic", "الاسم بالعربي")}>
          <input name="nameAr" required minLength={2} maxLength={60} dir="rtl" defaultValue={category?.nameAr} className={inputClass} />
        </Field>
        <Field label={t(locale, "Name in English (optional)", "الاسم بالإنجليزي (اختياري)")}>
          <input name="nameEn" maxLength={60} dir="ltr" defaultValue={category?.nameEn} className={inputClass} />
        </Field>
      </div>
      {category && (
        <label className="flex min-h-11 items-center gap-3 text-sm font-bold">
          <input type="checkbox" name="active" defaultChecked={category.active} className="size-5 accent-[#0e7468]" />
          {t(locale, "Show in the list", "تظهر في القايمة")}
        </label>
      )}
      <Submit state={state} pending={pending} label={category ? t(locale, "Save", "احفظ") : t(locale, "Add type", "ضيف نوع")} />
    </form>
  );
}

export function StartDateForm({ locale, startDate }: { locale: Locale; startDate: string }) {
  const [state, action, pending, keepTyped] = useMoneyForm(saveStartDateAction);
  return (
    <form ref={keepTyped} action={action} className="grid gap-3">
      <input type="hidden" name="locale" value={locale} />
      <Field
        label={t(locale, "Accounts start on", "الحسابات بتبدأ من")}
        hint={t(locale, "Anything before this date is left out of every figure.", "أي حاجة قبل التاريخ ده مش بتدخل في أي رقم.")}
      >
        <input name="startDate" type="date" required defaultValue={startDate} className={inputClass} />
      </Field>
      <Submit state={state} pending={pending} label={t(locale, "Save start date", "احفظ تاريخ البداية")} />
    </form>
  );
}
