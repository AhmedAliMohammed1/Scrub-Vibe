"use client";

import { useCallback, useRef, useState } from "react";
import { Loader2, X } from "lucide-react";
import { returnReasons } from "@/features/workshop/labels";
import type { Locale } from "@/lib/i18n";
import { useKeptForm } from "@/lib/use-kept-form";
import {
  addEntryAction,
  deleteReturnItemAction,
  deleteSaleAction,
  saleStatusAction,
  saveCategoryAction,
  saveOrderMoneyAction,
  saveProductCostsAction,
  savePartnerAction,
  saveReturnItemAction,
  saveSaleAction,
  saveStartDateAction,
  voidEntryAction,
} from "./actions";
import { accountName, accounts, channelName, channels, fromMinor, isolate, money, returnCharge, toMinor, type MoneyAccount } from "./format";
import { idle, type Category, type Lookups, type MoneyState, type Partner, type ProductPreset, type ReturnItem, type SaleRow, type StockOption } from "./types";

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

type Picked = { variantId: number; quantity: number };

/** The sale's own pieces are already out of the free stock while it holds them. */
const holdsStock = (sale: SaleRow) =>
  sale.status === "pending" || sale.status === "delivered" || (sale.status === "returned" && Boolean(sale.delivered_on) && !sale.restocked);

/** Colours and sizes sold, taken from the shop's stock. */
function StockPicker({
  locale,
  options,
  sale,
  picked,
  onChange,
  madeToOrder,
}: {
  madeToOrder?: boolean;
  locale: Locale;
  options: StockOption[];
  sale?: SaleRow;
  picked: Picked[];
  onChange: (next: Picked[], form: HTMLFormElement | null) => void;
}) {
  const ar = locale === "ar";
  const own = (variantId: number) =>
    sale && holdsStock(sale) ? (sale.items.find((item) => item.variantId === variantId)?.quantity ?? 0) : 0;
  const describe = (variantId: number) => {
    const option = options.find((item) => item.variantId === variantId);
    if (option) return [ar ? option.productAr : option.productEn, ar ? option.optionAr : option.optionEn].filter(Boolean).join(" · ");
    // No longer on sale in the shop, but still part of this sale.
    const item = sale?.items.find((entry) => entry.variantId === variantId);
    return (ar ? item?.labelAr : item?.labelEn) ?? `#${variantId}`;
  };
  const free = (variantId: number) => (options.find((item) => item.variantId === variantId)?.available ?? 0) + own(variantId);
  const products = [...new Set(options.map((option) => option.productId))];

  return (
    <fieldset className="min-w-0 rounded-xl border border-black/10 p-3">
      <legend className="px-1 text-sm font-bold">{t(locale, "Pieces from stock", "القطع من المخزون")}</legend>
      <p className="text-xs leading-5 text-[var(--text-muted)]">
        {t(locale, "They leave the shop's stock. Leave empty for something that is not on the website.", "بتتخصم من مخزون المتجر. سيبها فاضية لو الحاجة مش على الموقع.")}
      </p>
      {picked.length > 0 && (
        <ul className="mt-2 grid gap-2">
          {picked.map((entry) => {
            const short = entry.quantity > free(entry.variantId);
            return (
              <li key={entry.variantId} className="flex flex-wrap items-center gap-2 rounded-xl bg-[var(--surface-canvas)] px-3 py-2">
                <span className="min-w-0 basis-full text-sm font-bold sm:flex-1 sm:basis-40">
                  {isolate(describe(entry.variantId))}
                  <span className={`block text-xs font-normal ${short && !madeToOrder ? "text-[#8f3620]" : "text-[var(--text-muted)]"}`}>
                    {short
                      ? madeToOrder
                        ? t(locale, `${free(entry.variantId)} ready, ${entry.quantity - free(entry.variantId)} to be made`, `جاهز ${free(entry.variantId)}، و${entry.quantity - free(entry.variantId)} هيتصنع`)
                        : t(locale, `Only ${free(entry.variantId)} in stock`, `المتاح في المخزون ${free(entry.variantId)} بس`)
                      : t(locale, `${free(entry.variantId)} in stock`, `متاح ${free(entry.variantId)}`)}
                  </span>
                </span>
                <span className="text-xs text-[var(--text-muted)] sm:sr-only" aria-hidden="true">{t(locale, "How many", "العدد")}</span>
                <input
                  type="number"
                  min="1"
                  max="1000"
                  required
                  inputMode="numeric"
                  aria-label={t(locale, `How many: ${describe(entry.variantId)}`, `العدد: ${describe(entry.variantId)}`)}
                  value={entry.quantity || ""}
                  onChange={(event) => {
                    const quantity = Math.max(0, Math.trunc(Number(event.currentTarget.value)) || 0);
                    onChange(picked.map((item) => (item.variantId === entry.variantId ? { ...item, quantity } : item)), event.currentTarget.form);
                  }}
                  className="h-11 w-20 border border-black/15 bg-white px-2 text-center text-base outline-none focus:border-[#0e7468] focus:ring-2 focus:ring-[#0e7468]/30"
                />
                <button
                  type="button"
                  aria-label={t(locale, `Remove ${describe(entry.variantId)}`, `شيل ${describe(entry.variantId)}`)}
                  onClick={(event) => onChange(picked.filter((item) => item.variantId !== entry.variantId), event.currentTarget.form)}
                  className="ms-auto grid size-11 shrink-0 place-items-center rounded-full border border-black/15 bg-white sm:ms-0"
                >
                  <X size={16} aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <select
        aria-label={t(locale, "Add a colour and size", "ضيف لون ومقاس")}
        className={inputClass}
        value=""
        onChange={(event) => {
          const variantId = Number(event.currentTarget.value);
          if (!variantId) return;
          const already = picked.some((item) => item.variantId === variantId);
          onChange(
            already
              ? picked.map((item) => (item.variantId === variantId ? { ...item, quantity: item.quantity + 1 } : item))
              : [...picked, { variantId, quantity: 1 }],
            event.currentTarget.form,
          );
        }}
      >
        <option value="">{t(locale, "+ Add a colour and size", "+ ضيف لون ومقاس")}</option>
        {products.map((productId) => {
          const group = options.filter((option) => option.productId === productId);
          return (
            <optgroup key={productId} label={(ar ? group[0]!.productAr : group[0]!.productEn) ?? ""}>
              {group.map((option) => (
                <option key={option.variantId} value={option.variantId} disabled={!madeToOrder && free(option.variantId) <= 0}>
                  {(ar ? option.optionAr : option.optionEn) ?? `#${option.variantId}`} —{" "}
                  {free(option.variantId) > 0 ? t(locale, `${free(option.variantId)} in stock`, `متاح ${free(option.variantId)}`) : madeToOrder ? t(locale, "to be made", "هيتصنع") : t(locale, "sold out", "خلصت")}
                </option>
              ))}
            </optgroup>
          );
        })}
      </select>
    </fieldset>
  );
}

export function SaleForm({
  locale,
  today,
  stock,
  sale,
  madeToOrder,
}: {
  locale: Locale;
  today: string;
  stock: StockOption[];
  sale?: SaleRow;
  madeToOrder?: boolean;
}) {
  const [state, action, pending, keepTyped] = useMoneyForm(saveSaleAction);
  const start: Preview = {
    price: fromMinor(sale?.price_minor),
    cost: fromMinor(sale?.cost_minor),
    shipping: fromMinor(sale?.shipping_charged_minor),
    courier: fromMinor(sale?.courier_fee_minor),
  };
  const [preview, setPreview] = useState<Preview>(start);
  const kept = (sale?.items ?? []).flatMap((item) => (item.variantId === null ? [] : [{ variantId: item.variantId, quantity: item.quantity }]));
  const [picked, setPicked] = useState<Picked[]>(kept);
  const [saved, setSaved] = useState(state.at);
  // A saved new sale empties the boxes, so the running total and the pieces start again too.
  // A refused one has no time on it, and must keep what was picked.
  if (state.at !== undefined && state.at !== saved) {
    setSaved(state.at);
    if (!sale) {
      setPreview(start);
      setPicked([]);
    }
  }

  const read = (form: HTMLFormElement) => {
    const value = (name: string) => (form.elements.namedItem(name) as HTMLInputElement | null)?.value ?? "";
    setPreview({ price: value("price"), cost: value("cost"), shipping: value("shipping"), courier: value("courier") });
  };

  /** Fills the number of pieces, the cost and (for a new sale) the price; all stay editable. */
  const choose = (next: Picked[], form: HTMLFormElement | null) => {
    setPicked(next);
    if (!form || next.length === 0) return;
    const box = (name: string) => form.elements.namedItem(name) as HTMLInputElement;
    const chosen = next.map((entry) => ({ ...entry, option: stock.find((item) => item.variantId === entry.variantId) }));
    box("pieces").value = String(next.reduce((total, entry) => total + entry.quantity, 0));
    if (chosen.every((entry) => entry.option && entry.option.costMinor !== null)) {
      box("cost").value = fromMinor(chosen.reduce((total, entry) => total + entry.option!.costMinor! * entry.quantity, 0));
    }
    // A price already agreed on a saved sale is left alone.
    if (!sale && chosen.every((entry) => entry.option)) {
      box("price").value = fromMinor(chosen.reduce((total, entry) => total + entry.option!.priceMinor * entry.quantity, 0));
    }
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

      <input type="hidden" name="items" value={JSON.stringify(picked)} />
      <StockPicker locale={locale} options={stock} sale={sale} picked={picked} onChange={choose} madeToOrder={madeToOrder} />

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
          <input name="pieces" type="number" min="1" max="1000" required readOnly={picked.length > 0} defaultValue={sale?.pieces ?? 1} className={inputClass} />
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

/** Why it came back. Its pieces then wait in the Workshop to be checked. */
function ReturnReasonBoxes({ locale }: { locale: Locale }) {
  return (
    <fieldset className="min-w-0">
      <legend className="text-sm font-bold">{t(locale, "Why did it come back?", "رجع ليه؟")}</legend>
      <div className="mt-1 flex flex-wrap gap-2">
        {Object.entries(returnReasons).map(([code, [en, ar]]) => (
          <label
            key={code}
            className="flex min-h-11 cursor-pointer items-center rounded-full border border-black/15 bg-white px-4 text-sm font-semibold has-[:checked]:border-[#073b36] has-[:checked]:bg-[#073b36] has-[:checked]:text-white has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[#0e7468]"
          >
            <input type="radio" name="reason" value={code} required className="sr-only" />
            {t(locale, en, ar)}
          </label>
        ))}
      </div>
      <p className="mt-1 text-xs leading-5 text-[var(--text-muted)]">
        {t(locale, "The pieces wait in the Workshop: check them there to put them back in stock.", "القطع هتظهر في الورشة: افحصها هناك عشان ترجع للمخزون.")}
      </p>
    </fieldset>
  );
}

function RefundBoxes({ locale, refunded, returnFee }: { locale: Locale; refunded: number; returnFee: number }) {
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field
          label={t(locale, "Courier charge for bringing it back (EGP)", "مصاريف رجوع الشحنة (ج.م)")}
          hint={returnFee ? t(locale, "Filled in from the return items. Change it if the courier took something else.", "متحسبة من بنود المرتجع. عدّلها لو الشركة خدت غير كده.") : undefined}
        >
          <Amount name="returnFee" defaultValue={returnFee ? fromMinor(returnFee) : ""} placeholder="0" />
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
        <p className="text-sm text-[var(--text-muted)]">{t(locale, "This removes the sale for good. Its pieces go back to stock.", "ده هيمسح البيعة نهائي، وقطعها هترجع للمخزون.")}</p>
        <Submit state={state} pending={pending} label={t(locale, "Yes, remove it", "أيوه، امسحها")} className={dangerButtonClass} />
      </form>
    </details>
  );
}

/** What can happen next to a sale made outside the website. */
export function SaleActions({ locale, row, today, returnItems }: { locale: Locale; row: SaleRow; today: string; returnItems: ReturnItem[] }) {
  const returnFee = returnCharge(returnItems, row.courier_fee_minor);
  return (
    <div className="grid gap-3">
      {row.status === "pending" && (
        <>
          <StatusForm locale={locale} row={row} status="delivered" today={today} label={t(locale, "Customer received it", "العميل استلم")} />
          <details className="rounded-xl border border-black/10 px-3">
            <summary className="flex min-h-11 cursor-pointer items-center text-sm font-bold">{t(locale, "Came back without being received", "رجعت من غير ما يستلم")}</summary>
            <div className="pb-3">
              <StatusForm locale={locale} row={row} status="returned" today={today} label={t(locale, "Record the return", "سجّل المرتجع")} className={dangerButtonClass}>
                <ReturnReasonBoxes locale={locale} />
                <RefundBoxes locale={locale} refunded={0} returnFee={returnFee} />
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
              <ReturnReasonBoxes locale={locale} />
              <RefundBoxes locale={locale} refunded={row.price_minor + row.shipping_charged_minor} returnFee={returnFee} />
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
          <Amount name="cost" defaultValue={row.cost_typed ? fromMinor(row.cost_minor) : ""} placeholder={fromMinor(row.cost_minor)} />
        </Field>
        <Field label={t(locale, "What the courier took (EGP)", "اللي شركة الشحن خدته (ج.م)")} hint={t(locale, "Empty: the delivery price of the area.", "لو فاضية: سعر الشحن للمنطقة.")}>
          <Amount name="courier" defaultValue={row.courier_estimated ? "" : fromMinor(row.courier_fee_minor)} placeholder={fromMinor(row.courier_fee_minor)} />
        </Field>
      </div>
      {/* Most orders never need these, so they stay folded away until there is something in them. */}
      <details className="rounded-xl border border-black/10 px-3" open={row.return_fee_minor > 0 || row.refunded_minor > 0}>
        <summary className="flex min-h-11 cursor-pointer items-center text-sm font-bold">{t(locale, "It came back, or you gave money back", "رجع، أو رجّعت فلوس")}</summary>
        <div className="grid gap-4 pb-3">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label={t(locale, "Courier charge for bringing it back (EGP)", "مصاريف رجوع الشحنة (ج.م)")}
              hint={t(locale, "Filled in by itself when the order comes back.", "بتتحط لوحدها لما الأوردر يرجع.")}
            >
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
        </div>
      </details>
      <Submit state={state} pending={pending} label={t(locale, "Save figures", "احفظ الأرقام")} />
    </form>
  );
}

/** What one piece of each product costs, all on one screen. */
export function ProductCostsForm({ locale, products }: { locale: Locale; products: ProductPreset[] }) {
  const [state, action, pending, keepTyped] = useMoneyForm(saveProductCostsAction);
  return (
    <form ref={keepTyped} action={action} className="grid gap-3">
      <input type="hidden" name="locale" value={locale} />
      <ul className="grid gap-2 sm:grid-cols-2">
        {products.map((product) => (
          <li key={product.id} className="min-w-0 rounded-xl border border-black/10 p-3">
            <Field label={product.title} hint={t(locale, `Sells for ${money(product.priceMinor, locale)}`, `بيتباع بـ ${money(product.priceMinor, locale)}`)}>
              <Amount name={`cost-${product.id}`} defaultValue={fromMinor(product.costMinor)} placeholder="0…" />
            </Field>
          </li>
        ))}
      </ul>
      <Submit state={state} pending={pending} label={t(locale, "Save costs", "احفظ التكاليف")} />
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
  // A refused save keeps what was chosen, or the next press would record a different kind.
  if (state.at !== undefined && state.at !== saved) {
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

/** One thing every returned order costs. */
export function ReturnItemForm({ locale, item }: { locale: Locale; item?: ReturnItem }) {
  const [state, action, pending, keepTyped] = useMoneyForm(saveReturnItemAction);
  const start = item && item.amount === null ? "courier" : "fixed";
  const [mode, setMode] = useState<"fixed" | "courier">(start);
  const [saved, setSaved] = useState(state.at);
  // A saved new item empties the form, so the choice goes back with it.
  if (state.at !== undefined && state.at !== saved) {
    setSaved(state.at);
    if (!item) setMode(start);
  }
  return (
    <form ref={keepTyped} action={action} className="grid gap-4">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="itemId" value={item?.id ?? ""} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t(locale, "Name in Arabic", "الاسم بالعربي")}>
          <input name="nameAr" required minLength={2} maxLength={60} dir="rtl" autoComplete="off" defaultValue={item?.nameAr} className={inputClass} />
        </Field>
        <Field label={t(locale, "Name in English (optional)", "الاسم بالإنجليزي (اختياري)")}>
          <input name="nameEn" maxLength={60} dir="ltr" autoComplete="off" defaultValue={item?.nameEn} className={inputClass} />
        </Field>
      </div>
      <fieldset className="min-w-0">
        <legend className="text-sm font-bold">{t(locale, "How much?", "كام؟")}</legend>
        <div className="mt-1 flex flex-wrap gap-2">
          {([
            ["fixed", t(locale, "A fixed amount", "مبلغ ثابت")],
            ["courier", t(locale, "Same as that order's delivery", "زي شحن الأوردر نفسه")],
          ] as const).map(([value, label]) => (
            <label
              key={value}
              className="flex min-h-11 cursor-pointer items-center rounded-full border border-black/15 bg-white px-4 text-sm font-semibold has-[:checked]:border-[#073b36] has-[:checked]:bg-[#073b36] has-[:checked]:text-white has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[#0e7468]"
            >
              <input type="radio" name="mode" value={value} checked={mode === value} onChange={() => setMode(value)} className="sr-only" />
              {label}
            </label>
          ))}
        </div>
      </fieldset>
      {mode === "fixed" && (
        <Field label={t(locale, "Amount (EGP)", "المبلغ (ج.م)")}>
          <Amount name="amount" required defaultValue={fromMinor(item?.amount)} />
        </Field>
      )}
      <label className="flex min-h-11 items-start gap-3 py-1 text-sm font-bold">
        <input type="checkbox" name="paidToCourier" defaultChecked={item?.paidToCourier} className="mt-0.5 size-5 shrink-0 accent-[#0e7468]" />
        <span>
          {t(locale, "Money the courier takes", "فلوس بتدفعها لشركة الشحن")}
          <span className="mt-1 block text-xs font-normal leading-5 text-[var(--text-muted)]">
            {t(
              locale,
              "Ticked: it comes off the net profit. Not ticked (advertising, for example): it only shows in the return's loss.",
              "بعلامة: بتتخصم من صافي الربح. من غير علامة (زي الإعلان): بتظهر في خسارة المرتجع بس.",
            )}
          </span>
        </span>
      </label>
      <Submit state={state} pending={pending} label={item ? t(locale, "Save", "احفظ") : t(locale, "Add item", "ضيف البند")} />
    </form>
  );
}

export function DeleteReturnItem({ locale, item }: { locale: Locale; item: ReturnItem }) {
  const [state, action, pending, guard] = useMoneyForm(deleteReturnItemAction);
  return (
    <details className="rounded-xl border border-black/10 px-3">
      <summary className="flex min-h-11 cursor-pointer items-center text-sm font-bold text-[#8f3620]">{t(locale, "Remove this item", "شيل البند ده")}</summary>
      <form ref={guard} action={action} className="grid gap-2 pb-3">
        <input type="hidden" name="locale" value={locale} />
        <input type="hidden" name="itemId" value={item.id} />
        <p className="text-sm text-[var(--text-muted)]">
          {t(locale, "New returns will not include it. Old returns keep it.", "المرتجعات الجديدة مش هيتحسب فيها. القديمة هتفضل زي ما هي.")}
        </p>
        <Submit state={state} pending={pending} label={t(locale, "Yes, remove it", "أيوه، شيله")} className={dangerButtonClass} />
      </form>
    </details>
  );
}
