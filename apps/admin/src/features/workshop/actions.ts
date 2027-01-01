"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import type { Locale } from "@/lib/i18n";
import { revalidatePath } from "@/lib/revalidate-storefront";
import { createAdminClient } from "@/lib/supabase/admin";
import { accounts, toMinor } from "@/features/money/format";
import { workFrom } from "@/features/workers/rates";
import { requireRoles } from "@/server/auth/roles";
import { pieceProblems, returnReasons, workshopError, type PieceProblem, type ReturnReason } from "./labels";

const staff = () => requireRoles(["support", "warehouse", "admin", "super_admin"]);
const count = z.coerce.number().int().min(1).max(500);
const id = z.coerce.number().int().positive();

const localeOf = (data: FormData): Locale => (data.get("locale") === "ar" ? "ar" : "en");

/** Stock changed, so the screens that count it and the shop must be drawn again. */
function refresh(locale: Locale) {
  revalidatePath("/[locale]/admin", "layout");
  revalidatePath(`/${locale}`);
  revalidatePath(`/${locale}/shop`);
  revalidatePath("/[locale]/products/[slug]", "page");
}

function finish(path: string, query: Record<string, string>): never {
  redirect(`${path}${path.includes("?") ? "&" : "?"}${new URLSearchParams(query)}`);
}

const workshop = (locale: Locale, tab: "make" | "check" | "problems") =>
  `/${locale}/admin/workshop${tab === "make" ? "" : `?tab=${tab}`}`;

const words = (locale: Locale, en: string, ar: string) => (locale === "ar" ? ar : en);

export async function madeAction(data: FormData) {
  const locale = localeOf(data);
  const back = workshop(locale, "make");
  const parsed = z
    .object({
      variantId: id,
      quantity: count,
      paid: z.string().default(""),
      account: z.enum(accounts).default("cash"),
      seen: z.coerce.number().int().min(0).optional(),
    })
    .safeParse(Object.fromEntries(data));
  const paid = parsed.success && parsed.data.paid.trim() ? toMinor(parsed.data.paid) : 0;
  if (!parsed.success || paid === null)
    finish(back, { error: workshopError(paid === null ? "INVALID_AMOUNT" : "INVALID_QUANTITY", locale) });
  const work = workFrom(data);
  if (!work) finish(back, { error: workshopError("INVALID_AMOUNT", locale) });

  const { supabase } = await staff();
  const { data: result, error } = await supabase.rpc("workshop_made", {
    p_variant_id: parsed.data.variantId,
    p_quantity: parsed.data.quantity,
    p_paid_minor: paid,
    p_account: parsed.data.account,
    p_seen_needed: parsed.data.seen,
    ...(work.length ? { p_work: work } : {}),
  });
  if (error) finish(back, { error: workshopError(error.message, locale) });
  refresh(locale);
  const { toOrders, toStock } = result as { toOrders: number; toStock: number };
  finish(back, {
    done: words(
      locale,
      `Recorded: ${toOrders} for waiting orders, ${toStock} to stock.`,
      `اتسجلت: ${toOrders} للطلبات المستنية و${toStock} للمخزون.`,
    ),
  });
}

export async function useStockAction(data: FormData) {
  const locale = localeOf(data);
  const back = workshop(locale, "make");
  const parsed = z.object({ variantId: id }).safeParse(Object.fromEntries(data));
  if (!parsed.success) finish(back, { error: workshopError("NOT_FOUND", locale) });
  const { supabase } = await staff();
  const { data: taken, error } = await supabase.rpc("workshop_use_stock", { p_variant_id: parsed.data.variantId });
  if (error) finish(back, { error: workshopError(error.message, locale) });
  refresh(locale);
  finish(back, { done: words(locale, `${taken} taken from stock.`, `اتاخد من المخزون ${taken}.`) });
}

export async function inspectAction(data: FormData) {
  const locale = localeOf(data);
  const back = workshop(locale, "check");
  const parsed = z
    .object({
      id,
      quantity: count,
      verdict: z.enum(["good", "problem"]),
      bad: count.optional(),
      problem: z.string().optional(),
      note: z.string().trim().max(500).default(""),
    })
    .safeParse(Object.fromEntries(data));
  if (!parsed.success) finish(back, { error: workshopError("INVALID_QUANTITY", locale) });
  const { verdict, quantity, problem, note } = parsed.data;
  const bad = verdict === "good" ? 0 : (parsed.data.bad ?? quantity);
  if (verdict === "problem" && !Object.hasOwn(pieceProblems, problem ?? ""))
    finish(back, { error: workshopError("PROBLEM_REQUIRED", locale) });
  if (bad > quantity) finish(back, { error: workshopError("INVALID_QUANTITY", locale) });

  const { supabase } = await staff();
  const { error } = await supabase.rpc("inspect_returned", {
    p_id: parsed.data.id,
    p_good: quantity - bad,
    p_bad: bad,
    p_problem: verdict === "problem" ? (problem as PieceProblem) : undefined,
    p_note: note || undefined,
  });
  if (error) finish(back, { error: workshopError(error.message, locale) });
  refresh(locale);
  finish(back, {
    done: bad
      ? words(locale, `${bad} listed with a problem, ${quantity - bad} back to stock.`, `${bad} اتسجل عليها مشكلة و${quantity - bad} رجعت للمخزون.`)
      : words(locale, `${quantity} back to stock.`, `${quantity} رجعت للمخزون.`),
  });
}

export async function fixAction(data: FormData) {
  const locale = localeOf(data);
  const back = workshop(locale, "problems");
  const parsed = z.object({ id }).safeParse(Object.fromEntries(data));
  if (!parsed.success) finish(back, { error: workshopError("NOT_FOUND", locale) });
  const { supabase } = await staff();
  const { error } = await supabase.rpc("fix_returned", { p_id: parsed.data.id });
  if (error) finish(back, { error: workshopError(error.message, locale) });
  refresh(locale);
  finish(back, { done: words(locale, "Fixed and back in stock.", "اتصلحت ورجعت للمخزون.") });
}

export async function saveShopSettingsAction(data: FormData) {
  const locale = localeOf(data);
  const back = workshop(locale, "make");
  const days = z.coerce.number().int().min(1).max(60);
  const parsed = z.object({ madeToOrder: z.string().optional(), daysMin: days, daysMax: days }).safeParse(Object.fromEntries(data));
  if (!parsed.success) finish(back, { error: workshopError("INVALID_DAYS", locale) });
  const { supabase } = await requireRoles(["admin", "super_admin"]);
  const { error } = await supabase.rpc("save_shop_settings", {
    p_made_to_order: parsed.data.madeToOrder === "on",
    p_days_min: parsed.data.daysMin,
    p_days_max: parsed.data.daysMax,
  });
  if (error) finish(back, { error: workshopError(error.message, locale) });
  refresh(locale);
  revalidatePath(`/${locale}/checkout`);
  finish(back, { done: words(locale, "Settings saved.", "الإعدادات اتحفظت.") });
}

const orderForm = z.object({
  orderId: z.uuid(),
  currentFilter: z.string().max(40).default(""),
  currentPage: z.coerce.number().int().min(1).default(1),
});

function ordersPath(locale: Locale, filter: string, page: number) {
  const query = new URLSearchParams();
  if (filter) query.set("status", filter);
  if (page > 1) query.set("page", String(page));
  return `/${locale}/admin/orders${query.size ? `?${query}` : ""}`;
}

/** Everything still to be made for one order has been made. */
export async function orderMadeAction(data: FormData) {
  const locale = localeOf(data);
  const parsed = orderForm.safeParse(Object.fromEntries(data));
  if (!parsed.success) finish(ordersPath(locale, "", 1), { error: workshopError("ORDER_NOT_FOUND", locale) });
  const { orderId, currentFilter, currentPage } = parsed.data;
  const back = ordersPath(locale, currentFilter, currentPage);
  const { supabase } = await staff();

  const { data: items, error } = await createAdminClient()
    .from("order_items")
    .select("variant_id, quantity, allocated")
    .eq("order_id", orderId);
  if (error) finish(back, { error: workshopError(error.message, locale) });

  // The same colour and size can sit on two lines of one order.
  const needed = new Map<number, number>();
  for (const item of items ?? [])
    if (item.variant_id !== null && item.quantity > item.allocated)
      needed.set(item.variant_id, (needed.get(item.variant_id) ?? 0) + item.quantity - item.allocated);

  for (const [variantId, quantity] of needed) {
    const made = await supabase.rpc("workshop_made", {
      p_variant_id: variantId,
      p_quantity: quantity,
      p_source: "order",
      p_ref: orderId,
    });
    if (made.error) finish(back, { error: workshopError(made.error.message, locale) });
  }
  refresh(locale);
  finish(back, { success: words(locale, "Made. The order is ready to send.", "اتصنع. الطلب جاهز للشحن.") });
}

/** The parcel is back with us; its pieces wait to be checked. */
export async function orderCameBackAction(data: FormData) {
  const locale = localeOf(data);
  const parsed = orderForm
    .extend({ reason: z.string(), note: z.string().trim().max(500).default("") })
    .safeParse(Object.fromEntries(data));
  if (!parsed.success) finish(ordersPath(locale, "", 1), { error: workshopError("ORDER_NOT_FOUND", locale) });
  const { orderId, currentFilter, currentPage, reason, note } = parsed.data;
  const back = ordersPath(locale, currentFilter, currentPage);
  if (!Object.hasOwn(returnReasons, reason)) finish(back, { error: workshopError("REASON_REQUIRED", locale) });
  const { supabase } = await staff();
  const { error } = await supabase.rpc("order_came_back", {
    p_order_id: orderId,
    p_reason: reason as ReturnReason,
    p_note: note || undefined,
  });
  if (error) finish(back, { error: workshopError(error.message, locale) });
  refresh(locale);
  finish(workshop(locale, "check"), {
    done: words(locale, "Recorded as returned. Check the pieces below.", "اتسجل إنه رجع. افحص القطع تحت."),
  });
}
