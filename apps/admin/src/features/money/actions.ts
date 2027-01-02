"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { Locale } from "@/lib/i18n";
import { revalidatePath as revalidateShopPath } from "@/lib/revalidate-storefront";
import { returnReasons } from "@/features/workshop/labels";
import { requireMoneyAccess } from "./data";
import { accounts, channels, isolate, toMinor } from "./format";
import type { MoneyState } from "./types";

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const account = z.enum(accounts);
const id = z.coerce.number().int().positive();
const text = (max: number) => z.string().trim().max(max).default("");
/** A money box that must be filled in. */
const amount = z.string().transform((value, context) => {
  const minor = toMinor(value);
  if (minor === null) context.addIssue({ code: "custom", message: "amount" });
  return minor ?? 0;
});
/** A money box that may be left empty, meaning nothing. */
const optionalAmount = z.string().default("").transform((value, context) => {
  if (!value.trim()) return null;
  const minor = toMinor(value);
  if (minor === null) context.addIssue({ code: "custom", message: "amount" });
  return minor;
});

/** The colours and sizes picked, sent as one hidden box. */
const items = z.string().transform((value, context) => {
  const list = z
    .array(z.object({ variantId: z.number().int().positive(), quantity: z.number().int().min(1).max(1000) }))
    .max(50);
  try {
    return list.parse(JSON.parse(value)).map((item) => ({ variant_id: item.variantId, quantity: item.quantity }));
  } catch {
    context.addIssue({ code: "custom", message: "items" });
    return [];
  }
});

const databaseMessages: Record<string, [string, string]> = {
  STOCK_SHORT: ["There is not enough in stock", "الكمية دي مش موجودة في المخزون"],
  ALREADY_INSPECTED: ["Its pieces were already checked in the Workshop, so this cannot be undone.", "القطع اتفحصت في الورشة خلاص، فمينفعش التراجع."],
  ALREADY_CAME_BACK: ["Its pieces came back already, so they cannot be changed.", "قطعها رجعت خلاص، فمينفعش تتغير."],
  INVALID_ITEMS: ["A chosen piece is no longer available. Refresh the page.", "قطعة من اللي اخترتها مبقتش متاحة. حدّث الصفحة."],
  BEFORE_START: ["That date is before the accounts start. Change the start date in Settings.", "التاريخ ده قبل بداية الحسابات. ممكن تغيّر تاريخ البداية من الإعدادات."],
  DATE_IN_FUTURE: ["That date has not come yet.", "التاريخ ده لسه ما جاش."],
  DATE_ORDER: ["That date is before the sale itself.", "التاريخ ده قبل تاريخ البيع."],
  DEPOSIT_TOO_BIG: ["The deposit is more than the customer will pay.", "العربون أكبر من المبلغ اللي العميل هيدفعه."],
  REFUND_TOO_BIG: ["The refund is more than the customer paid.", "المبلغ الراجع أكبر من اللي العميل دفعه."],
  ALREADY_DELIVERED: ["The customer already received it. Mark it as returned instead.", "العميل استلم خلاص. سجّلها مرتجع بدل ملغي."],
  ONLY_UNPAID_PENDING: ["Only a sale that is still waiting, with no deposit, can be removed.", "تقدر تمسح البيعة لو لسه مستنية ومن غير عربون بس."],
  SHARES_OVER_100: ["The shares add up to more than 100%.", "مجموع النسب أكتر من ١٠٠٪."],
  SAME_ACCOUNT: ["Choose two different places.", "اختار مكانين مختلفين."],
  CATEGORY_REQUIRED: ["Choose what the money was spent on.", "اختار الفلوس اتصرفت في إيه."],
  PARTNER_REQUIRED: ["Choose the partner.", "اختار الشريك."],
  INVALID_AMOUNT: ["Type an amount above zero.", "اكتب مبلغ أكبر من صفر."],
  NOT_FOUND: ["This record was changed or removed. Refresh the page.", "السجل ده اتغيّر أو اتشال. حدّث الصفحة."],
};

function reply(locale: Locale, error: { message: string; details?: string } | null, done: [string, string]): MoneyState {
  const index = locale === "ar" ? 1 : 0;
  if (error) {
    const known = Object.keys(databaseMessages).find((code) => error.message.includes(code));
    let message = known ? databaseMessages[known]![index]! : ["It could not be saved. Try again.", "ما اتحفظش. حاول تاني."][index]!;
    if (known === "STOCK_SHORT") {
      // The database names the piece in Arabic and English, one per line.
      const names = (error.details ?? "").split("\n");
      message = `${message}: ${isolate(names[index === 1 ? 0 : 1] ?? names[0] ?? "")}`;
    }
    return { status: "error", message };
  }
  revalidatePath("/[locale]/admin/money", "layout");
  return { status: "success", message: done[index]!, at: Date.now() };
}

/** A sale moves stock, so the shop's cached pages must show what is left. */
const refreshShop = (locale: Locale) => revalidateShopPath(`/${locale}/shop`);

function read<Schema extends z.ZodTypeAny>(schema: Schema, formData: FormData) {
  const locale: Locale = formData.get("locale") === "ar" ? "ar" : "en";
  const parsed = schema.safeParse(Object.fromEntries(formData));
  const invalid: MoneyState = {
    status: "error",
    message:
      locale === "ar"
        ? "راجع الأرقام والتاريخ: اكتب المبالغ أرقام بس."
        : "Check the amounts and the date: type amounts as numbers only.",
  };
  return { locale, data: parsed.success ? (parsed.data as z.output<Schema>) : null, invalid };
}

const saleSchema = z.object({
  saleId: z.union([z.literal(""), id]).default(""),
  soldOn: date,
  customerName: text(120),
  channel: z.enum(channels),
  description: text(300),
  pieces: z.coerce.number().int().min(1).max(1000),
  price: amount,
  cost: amount,
  shipping: optionalAmount,
  courier: optionalAmount,
  deposit: optionalAmount,
  depositAccount: account,
  collectAccount: account,
  courierPaidFrom: account,
  delivered: z.string().optional(),
  note: text(500),
  items: items.optional(),
});

export async function saveSaleAction(_previous: MoneyState, formData: FormData): Promise<MoneyState> {
  const { locale, data, invalid } = read(saleSchema, formData);
  if (!data) return invalid;
  const { supabase } = await requireMoneyAccess();
  const { data: saleId, error } = await supabase.rpc("money_save_sale", {
    p_id: (data.saleId || null) as number,
    p: {
      sold_on: data.soldOn,
      customer_name: data.customerName,
      channel: data.channel,
      description: data.description,
      pieces: data.pieces,
      price_minor: data.price,
      cost_minor: data.cost,
      shipping_charged_minor: data.shipping ?? 0,
      // An empty courier box means the courier takes what the customer pays for delivery.
      courier_fee_minor: data.courier ?? data.shipping ?? 0,
      deposit_minor: data.deposit ?? 0,
      deposit_account: data.depositAccount,
      collect_account: data.collectAccount,
      courier_paid_from: data.courierPaidFrom,
      note: data.note,
      items: data.items,
    },
  });
  if (!error) refreshShop(locale);
  if (!error && data.delivered === "on" && !data.saleId) {
    const marked = await supabase.rpc("money_set_sale_status", {
      p_id: saleId as number,
      p_status: "delivered",
      p_date: data.soldOn,
    });
    if (marked.error) return reply(locale, marked.error, ["", ""]);
  }
  return reply(locale, error, data.saleId ? ["Sale updated.", "اتعدّلت البيعة."] : ["Sale saved.", "اتسجلت البيعة."]);
}

const statusSchema = z.object({
  saleId: id,
  status: z.enum(["pending", "delivered", "returned", "cancelled"]),
  date: date,
  returnFee: optionalAmount,
  refunded: optionalAmount,
  refundAccount: account.default("cash"),
  reason: z.string().optional(),
});

export async function saleStatusAction(_previous: MoneyState, formData: FormData): Promise<MoneyState> {
  const { locale, data, invalid } = read(statusSchema, formData);
  if (!data) return invalid;
  const { supabase } = await requireMoneyAccess();
  const { error } = await supabase.rpc("money_set_sale_status", {
    p_id: data.saleId,
    p_status: data.status,
    p_date: data.date,
    p_return_fee: data.returnFee ?? 0,
    p_refunded: data.refunded ?? 0,
    p_refund_account: data.refundAccount,
    p_reason: data.reason && Object.hasOwn(returnReasons, data.reason) ? data.reason : undefined,
  });
  if (!error) refreshShop(locale);
  return reply(locale, error, ["Updated.", "اتحدّثت."]);
}

export async function deleteSaleAction(_previous: MoneyState, formData: FormData): Promise<MoneyState> {
  const { locale, data, invalid } = read(z.object({ saleId: id }), formData);
  if (!data) return invalid;
  const { supabase } = await requireMoneyAccess();
  const { error } = await supabase.rpc("money_delete_sale", { p_id: data.saleId });
  if (!error) refreshShop(locale);
  return reply(locale, error, ["Removed.", "اتمسحت."]);
}

const orderSchema = z.object({
  orderId: z.string().uuid(),
  cost: optionalAmount,
  courier: optionalAmount,
  returnFee: optionalAmount,
  refunded: optionalAmount,
  refundAccount: account,
});

export async function saveOrderMoneyAction(_previous: MoneyState, formData: FormData): Promise<MoneyState> {
  const { locale, data, invalid } = read(orderSchema, formData);
  if (!data) return invalid;
  const { supabase } = await requireMoneyAccess();
  const { error } = await supabase.rpc("money_save_order", {
    p_order_id: data.orderId,
    // Empty boxes go back to the automatic figures.
    p_cost: data.cost as number,
    p_courier: data.courier as number,
    p_return_fee: data.returnFee ?? 0,
    p_refunded: data.refunded ?? 0,
    p_refund_account: data.refundAccount,
  });
  return reply(locale, error, ["Saved.", "اتحفظ."]);
}

/** One box per product, named cost-<id>. An empty box leaves that product as it is. */
export async function saveProductCostsAction(_previous: MoneyState, formData: FormData): Promise<MoneyState> {
  const locale: Locale = formData.get("locale") === "en" ? "en" : "ar";
  const ar = locale === "ar";
  const costs: { productId: number; cost: number }[] = [];
  for (const [name, value] of formData.entries()) {
    const match = /^cost-(\d+)$/.exec(name);
    if (!match || typeof value !== "string" || !value.trim()) continue;
    const cost = toMinor(value);
    if (cost === null) {
      return { status: "error", message: ar ? `اكتب رقم صحيح بدل «${value.trim()}».` : `“${value.trim()}” is not an amount.` };
    }
    costs.push({ productId: Number(match[1]), cost });
  }
  if (!costs.length) return { status: "error", message: ar ? "اكتب تكلفة منتج واحد على الأقل." : "Type at least one cost." };
  const { supabase } = await requireMoneyAccess();
  const { error } = await supabase.rpc("money_save_product_costs", { p_costs: costs });
  return reply(locale, error, ["Costs saved.", "التكاليف اتحفظت."]);
}

const entrySchema = z.object({
  kind: z.enum(["expense", "purchase", "other_income", "partner_withdrawal", "partner_deposit", "opening", "adjustment", "transfer"]),
  amount,
  date,
  account,
  toAccount: account.optional(),
  categoryId: id.optional(),
  partnerId: id.optional(),
  note: text(500),
});

export async function addEntryAction(_previous: MoneyState, formData: FormData): Promise<MoneyState> {
  const { locale, data, invalid } = read(entrySchema, formData);
  if (!data) return invalid;
  const { supabase } = await requireMoneyAccess();
  const { error } = await supabase.rpc("money_add_entry", {
    p_kind: data.kind,
    p_date: data.date,
    p_account: data.account,
    p_amount: data.amount,
    p_to_account: data.toAccount,
    p_category: data.categoryId,
    p_partner: data.partnerId,
    p_note: data.note,
  });
  return reply(locale, error, ["Recorded.", "اتسجل."]);
}

export async function voidEntryAction(_previous: MoneyState, formData: FormData): Promise<MoneyState> {
  const { locale, data, invalid } = read(z.object({ entryId: id }), formData);
  if (!data) return invalid;
  const { supabase } = await requireMoneyAccess();
  const { error } = await supabase.rpc("money_void_entry", { p_id: data.entryId });
  return reply(locale, error, ["Cancelled.", "اتلغى."]);
}

const partnerSchema = z.object({
  partnerId: z.union([z.literal(""), id]).default(""),
  name: z.string().trim().min(2).max(80),
  share: z.coerce.number().min(0).max(100),
  active: z.string().optional(),
});

export async function savePartnerAction(_previous: MoneyState, formData: FormData): Promise<MoneyState> {
  const { locale, data, invalid } = read(partnerSchema, formData);
  if (!data) return invalid;
  const { supabase } = await requireMoneyAccess();
  const { error } = await supabase.rpc("money_save_partner", {
    p_id: (data.partnerId || null) as number,
    p_name: data.name,
    p_share_bps: Math.round(data.share * 100),
    p_active: data.partnerId ? data.active === "on" : true,
  });
  return reply(locale, error, ["Partner saved.", "اتحفظ الشريك."]);
}

const categorySchema = z.object({
  categoryId: z.union([z.literal(""), id]).default(""),
  nameAr: z.string().trim().min(2).max(60),
  nameEn: z.string().trim().max(60).default(""),
  active: z.string().optional(),
});

export async function saveCategoryAction(_previous: MoneyState, formData: FormData): Promise<MoneyState> {
  const { locale, data, invalid } = read(categorySchema, formData);
  if (!data) return invalid;
  const { supabase } = await requireMoneyAccess();
  const { error } = await supabase.rpc("money_save_category", {
    p_id: (data.categoryId || null) as number,
    p_name_ar: data.nameAr,
    p_name_en: data.nameEn.length >= 2 ? data.nameEn : data.nameAr,
    p_active: data.categoryId ? data.active === "on" : true,
  });
  return reply(locale, error, ["Saved.", "اتحفظ."]);
}

export async function saveStartDateAction(_previous: MoneyState, formData: FormData): Promise<MoneyState> {
  const { locale, data, invalid } = read(z.object({ startDate: date }), formData);
  if (!data) return invalid;
  const { supabase } = await requireMoneyAccess();
  const { error } = await supabase.rpc("money_set_start_date", { p_date: data.startDate });
  return reply(locale, error, ["Start date saved.", "اتحفظ تاريخ البداية."]);
}

const returnItemSchema = z.object({
  itemId: z.union([z.literal(""), id]).default(""),
  nameAr: z.string().trim().min(2).max(60),
  nameEn: z.string().trim().max(60).default(""),
  mode: z.enum(["fixed", "courier"]),
  amount: optionalAmount,
  paidToCourier: z.string().optional(),
});

export async function saveReturnItemAction(_previous: MoneyState, formData: FormData): Promise<MoneyState> {
  const { locale, data, invalid } = read(returnItemSchema, formData);
  if (!data) return invalid;
  // A fixed item needs its price; an empty box must not turn into "same as delivery".
  if (data.mode === "fixed" && data.amount === null) {
    return { status: "error", message: locale === "ar" ? "اكتب المبلغ." : "Type the amount." };
  }
  const { supabase } = await requireMoneyAccess();
  const { error } = await supabase.rpc("money_save_return_item", {
    p_id: (data.itemId || null) as number,
    p_name_ar: data.nameAr,
    p_name_en: data.nameEn.length >= 2 ? data.nameEn : data.nameAr,
    p_amount: (data.mode === "fixed" ? data.amount : null) as number,
    p_paid_to_courier: data.paidToCourier === "on",
  });
  return reply(locale, error, ["Saved.", "اتحفظ."]);
}

export async function deleteReturnItemAction(_previous: MoneyState, formData: FormData): Promise<MoneyState> {
  const { locale, data, invalid } = read(z.object({ itemId: id }), formData);
  if (!data) return invalid;
  const { supabase } = await requireMoneyAccess();
  const { error } = await supabase.rpc("money_delete_return_item", { p_id: data.itemId });
  return reply(locale, error, ["Removed.", "اتشال."]);
}
