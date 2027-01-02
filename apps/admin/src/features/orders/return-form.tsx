"use client";

import { useState } from "react";
import { Check, ChevronDown, Loader2, Minus, Plus, Undo2 } from "lucide-react";
import { accountName, accounts, fromMinor, money, toMinor, type MoneyAccount } from "@/features/money/format";
import { returnReasons, type ReturnReason } from "@/features/workshop/labels";
import type { Locale } from "@/lib/i18n";
import { useKeptForm } from "@/lib/use-kept-form";
import { recordReturnAction } from "./return-actions";

export type ReturnLine = {
  id: number;
  title: string;
  detail: string;
  /** Pieces still with the customer. */
  left: number;
  /** What one piece cost the customer, discounts taken off. */
  unitMinor: number;
};

/** parcel: never delivered, comes back whole. pieces: after delivery. money: everything is already back. */
export type ReturnMode = "parcel" | "pieces" | "money";

type Money = "refunded" | "later" | "none";

const reasonsFor: Record<"parcel" | "pieces", ReturnReason[]> = {
  parcel: ["refused", "no_answer", "shipping_damage", "changed_mind", "other"],
  pieces: ["size", "colour", "changed_mind", "defect", "shipping_damage", "other"],
};

const chip =
  "flex min-h-11 cursor-pointer touch-manipulation items-center rounded-full border border-black/15 bg-white px-4 text-sm font-semibold hover:border-[#073b36] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0e7468] has-[:checked]:border-[#073b36] has-[:checked]:bg-[#073b36] has-[:checked]:text-white has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[#0e7468]";
const card =
  "flex min-h-14 cursor-pointer touch-manipulation items-start gap-3 rounded-2xl border border-black/15 bg-white p-3 hover:border-[#073b36] has-[:checked]:border-[#073b36] has-[:checked]:bg-[#f2f6f4] has-[:checked]:ring-1 has-[:checked]:ring-[#073b36] has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[#0e7468]";
const input = "h-12 w-full rounded-xl border border-black/20 bg-white px-3 text-base focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0e7468]";
const round =
  "flex size-11 touch-manipulation items-center justify-center rounded-full border border-black/20 bg-white hover:bg-[#f2f6f4] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0e7468] disabled:opacity-35";

function Step({ number, title, children }: { number: number; title: string; children: React.ReactNode }) {
  return (
    <fieldset className="min-w-0">
      <legend className="flex items-center gap-2 text-base font-bold">
        <span aria-hidden="true" className="flex size-7 items-center justify-center rounded-full bg-[#073b36] text-sm text-white">{number}</span>
        {title}
      </legend>
      <div className="mt-3 grid gap-2">{children}</div>
    </fieldset>
  );
}

export function ReturnForm({
  locale,
  orderId,
  filter,
  page,
  mode,
  lines,
  canMoney,
  paid,
  refunded,
  courierBack,
  lockedAccount,
  open,
  title,
  hint,
}: {
  locale: Locale;
  orderId: string;
  filter: string;
  page: number;
  mode: ReturnMode;
  lines: ReturnLine[];
  canMoney: boolean;
  paid: number;
  refunded: number;
  courierBack: number;
  lockedAccount: MoneyAccount | null;
  open?: boolean;
  title: string;
  hint: string;
}) {
  const ar = locale === "ar";
  const say = (en: string, arabic: string) => (ar ? arabic : en);
  const refundable = Math.max(0, paid - refunded);
  const [qty, setQty] = useState<Record<number, number>>(() =>
    Object.fromEntries(lines.map((line) => [line.id, mode === "parcel" ? line.left : 0])),
  );
  const [reason, setReason] = useState("");
  // Nothing is chosen for the person: a guessed answer about money is how mistakes happen.
  const [choice, setChoice] = useState<Money | "">(!canMoney ? "later" : refundable === 0 ? "none" : "");
  const [amount, setAmount] = useState("");
  const [account, setAccount] = useState<MoneyAccount | "">(lockedAccount ?? "");
  const [courier, setCourier] = useState("");
  const [tried, setTried] = useState(false);
  const [state, formAction, pending, keepTyped] = useKeptForm(recordReturnAction, { status: "idle" as const });

  const leftTotal = lines.reduce((sum, line) => sum + line.left, 0);
  const count = lines.reduce((sum, line) => sum + (qty[line.id] ?? 0), 0);
  const value = lines.reduce((sum, line) => sum + (qty[line.id] ?? 0) * line.unitMinor, 0);
  const amountMinor = amount.trim() ? toMinor(amount) : null;
  const set = (line: ReturnLine, next: number) => setQty((current) => ({ ...current, [line.id]: Math.min(line.left, Math.max(0, next)) }));
  const becomes = count === 0 ? null : count === leftTotal ? say("Returned", "مرتجع") : say("Partly returned", "مرتجع جزئياً");

  function missing() {
    const list: string[] = [];
    const moneyOnly = choice === "refunded" || courier.trim() !== "" || (choice === "none" && open);
    if (mode === "pieces" && count === 0 && !moneyOnly) list.push(say("Choose the piece that came back.", "اختار القطعة اللي رجعت."));
    if (count > 0 && !reason) list.push(say("Choose why it came back.", "اختار رجع ليه."));
    if (canMoney && !choice) list.push(say("Say what happened with the money.", "قول حصل إيه في الفلوس."));
    if (choice === "refunded") {
      if (amountMinor === null || amountMinor <= 0) list.push(say("Type the amount you gave back.", "اكتب المبلغ اللي رجّعته."));
      else if (amountMinor > refundable) list.push(say(`At most ${money(refundable, locale)} can be given back.`, `أقصى مبلغ يترجع ${money(refundable, locale)}.`));
      if (!account) list.push(say("Choose where you paid it from.", "اختار رجّعتها منين."));
    }
    if (courier.trim() && toMinor(courier) === null) list.push(say("Type the courier charge as a number.", "اكتب مصاريف الرجوع أرقام."));
    return list;
  }

  const problems = tried ? missing() : [];

  const summary: string[] = [];
  if (count > 0) summary.push(say(`${count} of ${leftTotal} pieces came back. The order becomes “${becomes}”.`, `رجع ${count} من ${leftTotal} قطعة. الطلب هيبقى «${becomes}».`));
  if (count > 0) summary.push(say("The pieces wait in the Workshop to be checked before they go back to stock.", "القطع هتستنى الفحص في الورشة قبل ما ترجع المخزون."));
  if (choice === "refunded" && amountMinor && account) summary.push(say(`${money(amountMinor, locale)} given back from ${accountName(account, locale)}.`, `رجّعت ${money(amountMinor, locale)} من ${accountName(account, locale)}.`));
  if (choice === "later" && canMoney) summary.push(say("No money is recorded yet. A reminder stays until you record it.", "مفيش فلوس هتتسجل دلوقتي. هيفضل تنبيه لحد ما تسجّلها."));
  if (choice === "none") summary.push(say("No money goes back to the customer.", "مفيش فلوس هترجع للعميل."));

  const choices: [Money, string, string][] = [
    ["refunded", say("I gave money back", "رجّعت فلوس للعميل"), say("Taken off the accounts now", "هتتخصم من الحسابات دلوقتي")],
    ["later", say("I will pay it back later", "لسه هرجّعها"), say("A reminder stays until recorded", "هيفضل تنبيه لحد ما تسجّلها")],
    ["none", say("Nothing to give back", "مفيش فلوس هترجع"), say("A swap, or nothing was paid", "استبدال، أو العميل مدفعش")],
  ];
  let number = 0;

  return (
    <details open={open} className="group rounded-2xl border border-black/10 bg-white">
      <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-4 py-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0e7468] [&::-webkit-details-marker]:hidden">
        <Undo2 size={20} aria-hidden="true" className="shrink-0 text-[#8f3620]" />
        <span className="min-w-0 flex-1">
          <span className="block text-base font-bold text-[#8f3620]">{title}</span>
          <span className="block text-sm text-[var(--text-muted)]">{hint}</span>
        </span>
        <ChevronDown size={20} aria-hidden="true" className="shrink-0 group-open:rotate-180" />
      </summary>
      <form
        ref={keepTyped}
        action={formAction}
        noValidate
        onSubmit={(event) => {
          setTried(true);
          if (pending || missing().length) event.preventDefault();
        }}
        className="grid gap-5 border-t border-black/10 p-4"
      >
        <input type="hidden" name="locale" value={locale} />
        <input type="hidden" name="orderId" value={orderId} />
        <input type="hidden" name="currentFilter" value={filter} />
        <input type="hidden" name="currentPage" value={page} />
        <input type="hidden" name="money" value={choice || "later"} />
        {canMoney && <input type="hidden" name="seenRefunded" value={refunded} />}
        {canMoney && <input type="hidden" name="seenCourier" value={courierBack} />}
        {mode !== "money" && lines.map((line) => <input key={line.id} type="hidden" name={`qty-${line.id}`} value={qty[line.id] ?? 0} />)}

        {mode !== "money" && (
          <Step number={++number} title={mode === "parcel" ? say("The whole parcel came back", "الشحنة كلها رجعت") : say("Which pieces came back?", "أنهي قطع رجعت؟")}>
            <ul className="grid gap-2">
              {lines.filter((line) => line.left > 0).map((line) => (
                <li key={line.id} className={`flex flex-wrap items-center gap-3 rounded-2xl border p-3 ${qty[line.id] ? "border-[#073b36] bg-[#f2f6f4]" : "border-black/10"}`}>
                  <span className="min-w-0 flex-1 basis-40">
                    <span className="block break-words text-sm font-bold">{line.title}</span>
                    <span className="block text-sm text-[var(--text-muted)]">{line.detail} · {say(`${line.left} with the customer`, `مع العميل ${line.left}`)}</span>
                  </span>
                  {mode === "pieces" ? (
                    <span className="flex items-center gap-2" role="group" aria-label={say(`Pieces of ${line.title} ${line.detail} that came back`, `عدد اللي رجع من ${line.title} ${line.detail}`)}>
                      <button type="button" className={round} onClick={() => set(line, (qty[line.id] ?? 0) - 1)} disabled={!qty[line.id]} aria-label={say("One less", "قلّل واحدة")}>
                        <Minus size={18} aria-hidden="true" />
                      </button>
                      <output aria-live="polite" className="w-8 text-center text-xl font-black tabular-nums">{qty[line.id] ?? 0}</output>
                      <button type="button" className={round} onClick={() => set(line, (qty[line.id] ?? 0) + 1)} disabled={(qty[line.id] ?? 0) >= line.left} aria-label={say("One more", "زوّد واحدة")}>
                        <Plus size={18} aria-hidden="true" />
                      </button>
                    </span>
                  ) : (
                    <span className="text-xl font-black tabular-nums">×{line.left}</span>
                  )}
                </li>
              ))}
            </ul>
            {mode === "pieces" && leftTotal > 1 && (
              <button
                type="button"
                onClick={() => setQty(Object.fromEntries(lines.map((line) => [line.id, count === leftTotal ? 0 : line.left])))}
                className="min-h-11 w-fit rounded-full border border-black/20 px-4 text-sm font-bold hover:bg-[#f2f6f4] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0e7468]"
              >
                {count === leftTotal ? say("Clear", "امسح الاختيار") : say("Everything came back", "كله رجع")}
              </button>
            )}
          </Step>
        )}

        {count > 0 && (
          <Step number={++number} title={say("Why did it come back?", "رجع ليه؟")}>
            <div className="flex flex-wrap gap-2">
              {reasonsFor[mode === "parcel" ? "parcel" : "pieces"].map((code) => (
                <label key={code} className={chip}>
                  <input type="radio" name="reason" value={code} checked={reason === code} onChange={() => setReason(code)} className="sr-only" />
                  {returnReasons[code][ar ? 1 : 0]}
                </label>
              ))}
            </div>
            <label className="grid gap-1 text-sm font-semibold">
              {say("Note for the team (optional)", "ملاحظة للفريق (اختياري)")}
              <input name="note" maxLength={500} autoComplete="off" className={input} />
            </label>
          </Step>
        )}

        {canMoney ? (
          <Step number={++number} title={say("What happened with the money?", "والفلوس؟")}>
            <p className="text-sm text-[var(--text-muted)]">
              {say(`The customer paid ${money(paid, locale)}`, `العميل دفع ${money(paid, locale)}`)}
              {refunded > 0 && say(` · already given back ${money(refunded, locale)}`, ` · رجعله قبل كده ${money(refunded, locale)}`)}
            </p>
            <div className="grid gap-2 sm:grid-cols-3">
              {choices
                .filter(([key]) => (key !== "refunded" || refundable > 0) && (key !== "later" || (mode !== "money" && refundable > 0)))
                .map(([key, label, note]) => (
                  <label key={key} className={card}>
                    <input type="radio" name="choice" value={key} checked={choice === key} onChange={() => setChoice(key)} className="mt-1 size-4 shrink-0 accent-[#073b36]" />
                    <span className="min-w-0">
                      <span className="block text-sm font-bold">{label}</span>
                      <span className="block text-xs text-[var(--text-muted)]">{note}</span>
                    </span>
                  </label>
                ))}
            </div>
            {choice === "refunded" && (
              <div className="grid gap-3 rounded-2xl bg-[#f2f6f4] p-3">
                <label className="grid gap-1 text-sm font-semibold">
                  {say("Amount given back (EGP)", "المبلغ اللي رجّعته (ج.م)")}
                  <input name="amount" inputMode="decimal" autoComplete="off" dir="ltr" value={amount} onChange={(event) => setAmount(event.target.value)} className={`${input} text-end text-xl font-black tabular-nums`} />
                </label>
                <div className="flex flex-wrap gap-2">
                  {count > 0 && value > 0 && value < refundable && (
                    <button type="button" onClick={() => setAmount(fromMinor(value))} className={chip}>
                      {say(`Value of the pieces: ${money(value, locale)}`, `قيمة القطع: ${money(value, locale)}`)}
                    </button>
                  )}
                  <button type="button" onClick={() => setAmount(fromMinor(refundable))} className={chip}>
                    {say(`Everything: ${money(refundable, locale)}`, `كل المبلغ: ${money(refundable, locale)}`)}
                  </button>
                </div>
                <fieldset className="min-w-0">
                  <legend className="text-sm font-bold">{say("Paid from", "رجّعتها منين؟")}</legend>
                  <div className="mt-1 flex flex-wrap gap-2">
                    {accounts.filter((item) => !lockedAccount || item === lockedAccount).map((item) => (
                      <label key={item} className={chip}>
                        <input type="radio" name="account" value={item} checked={account === item} onChange={() => setAccount(item)} className="sr-only" />
                        {accountName(item, locale)}
                      </label>
                    ))}
                  </div>
                </fieldset>
              </div>
            )}
            <label className="grid gap-1 text-sm font-semibold">
              {say("What the courier charged to bring it back (EGP, optional)", "شركة الشحن خدت كام عشان ترجّعها؟ (ج.م، اختياري)")}
              <input name="courier" inputMode="decimal" autoComplete="off" dir="ltr" value={courier} onChange={(event) => setCourier(event.target.value)} className={`${input} text-end tabular-nums`} />
              <span className="text-xs font-normal text-[var(--text-muted)]">
                {courierBack > 0
                  ? say(`${money(courierBack, locale)} is already recorded. Type only a new charge.`, `متسجل قبل كده ${money(courierBack, locale)}. اكتب الجديد بس.`)
                  : say("Empty: taken from the return items in Money → Returns.", "لو فاضية: بتتحسب من بنود المرتجعات في الحسابات.")}
              </span>
            </label>
          </Step>
        ) : (
          <p className="rounded-xl bg-[#f2f6f4] px-4 py-3 text-sm font-semibold">
            {say("An admin records the money after you record the pieces.", "سجّل القطع، والمدير هيسجّل الفلوس.")}
          </p>
        )}

        {summary.length > 0 && (
          <div className="rounded-2xl border border-[#073b36]/25 bg-white p-3">
            <p className="text-sm font-bold">{say("This will be recorded", "هيتسجّل كده")}</p>
            <ul className="mt-1 grid gap-1 text-sm leading-6">
              {summary.map((line) => (
                <li key={line} className="flex gap-2">
                  <Check size={16} aria-hidden="true" className="mt-1 shrink-0 text-[#0e7468]" />
                  <span className="min-w-0">{line}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div role="alert" aria-live="assertive" className={problems.length || state.status === "error" ? "rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm font-semibold text-red-800" : ""}>
          {problems.length > 0
            ? problems.map((problem) => <p key={problem}>{problem}</p>)
            : state.status === "error" && <p>{state.message}</p>}
        </div>

        <button
          type="submit"
          disabled={pending}
          className="flex min-h-12 touch-manipulation items-center justify-center gap-2 rounded-full bg-[#8f3620] px-5 text-base font-bold text-white hover:bg-[#7a2d1a] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8f3620] disabled:cursor-wait disabled:opacity-60"
        >
          {pending && <Loader2 size={18} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />}
          {mode === "money" ? say("Record the money", "سجّل الفلوس") : say("Record the return", "سجّل المرتجع")}
        </button>
      </form>
    </details>
  );
}
