"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { accounts, toMinor } from "@/features/money/format";
import type { Locale } from "@/lib/i18n";
import { revalidatePath } from "@/lib/revalidate-storefront";
import { requireRoles } from "@/server/auth/roles";

export type ReturnState = { status: "idle" | "error"; message?: string };

const schema = z.object({
  locale: z.enum(["en", "ar"]),
  orderId: z.uuid(),
  reason: z.string().max(40).default(""),
  note: z.string().trim().max(500).default(""),
  money: z.enum(["refunded", "later", "none"]),
  amount: z.string().max(20).default(""),
  account: z.union([z.literal(""), z.enum(accounts)]).default(""),
  courier: z.string().max(20).default(""),
  currentFilter: z.string().max(40).default(""),
  currentPage: z.coerce.number().int().min(1).default(1),
  seenRefunded: z.coerce.number().int().min(0).optional(),
  seenCourier: z.coerce.number().int().min(0).optional(),
});

const errors: Record<string, [en: string, ar: string]> = {
  STALE_SCREEN: ["The order changed after this screen opened. Refresh the page.", "الطلب اتغيّر من ساعة ما فتحت الشاشة. حدّث الصفحة."],
  REASON_REQUIRED: ["Choose why it came back.", "اختار رجع ليه."],
  NOTHING_TO_RECORD: ["Choose a piece that came back, or record the money.", "اختار قطعة رجعت، أو سجّل الفلوس."],
  REFUND_AMOUNT_REQUIRED: ["Type the amount you gave back.", "اكتب المبلغ اللي رجّعته."],
  REFUND_TOO_BIG: ["That is more than the customer paid.", "المبلغ ده أكتر من اللي العميل دفعه."],
  REFUND_ACCOUNT_REQUIRED: ["Choose where you paid it from.", "اختار رجّعتها منين."],
  REFUND_ACCOUNT_MISMATCH: ["The earlier refund came from another account. Use the same one.", "الفلوس اللي رجعت قبل كده كانت من حساب تاني. اختار نفس الحساب."],
  RETURN_REQUEST_OPEN: ["The customer has an open return request. Finish it in Returns and offers.", "العميل عنده طلب مرتجع مفتوح. خلّصه من «المرتجعات والعروض»."],
  MONEY_FORBIDDEN: ["Only an admin can record money.", "تسجيل الفلوس للمدير بس."],
  WHOLE_PARCEL_ONLY: ["A parcel that was not delivered comes back whole.", "الشحنة اللي ما اتسلمتش بترجع كلها."],
  ORDER_NOT_SENT: ["Only a sent or delivered order can come back.", "الرجوع للطلبات اللي اتشحنت أو اتسلمت بس."],
};

/** Records the pieces that came back and the money given back, in one step. */
export async function recordReturnAction(_previous: ReturnState, data: FormData): Promise<ReturnState> {
  const locale: Locale = data.get("locale") === "en" ? "en" : "ar";
  const ar = locale === "ar";
  const fail = (code: string): ReturnState => {
    const pair = Object.entries(errors).find(([key]) => code.includes(key))?.[1];
    return { status: "error", message: pair ? pair[ar ? 1 : 0] : ar ? "ما اتسجلش. حدّث الصفحة وجرّب تاني." : "Nothing was recorded. Refresh the page and try again." };
  };
  const parsed = schema.safeParse(Object.fromEntries(data));
  if (!parsed.success) return fail("");
  const value = parsed.data;

  const items: { id: number; quantity: number }[] = [];
  for (const [name, raw] of data.entries()) {
    const match = /^qty-(\d+)$/.exec(name);
    if (!match || typeof raw !== "string") continue;
    const quantity = Number(raw);
    if (!Number.isInteger(quantity) || quantity < 0 || quantity > 1000) return fail("STALE_SCREEN");
    if (quantity > 0) items.push({ id: Number(match[1]), quantity });
  }
  const refund = value.money === "refunded" ? toMinor(value.amount) : 0;
  if (refund === null) return fail("REFUND_AMOUNT_REQUIRED");
  const courier = value.courier.trim() ? toMinor(value.courier) : 0;
  if (courier === null) return { status: "error", message: ar ? "اكتب مصاريف الرجوع أرقام." : "Type the courier charge as a number." };

  const { supabase } = await requireRoles(["support", "warehouse", "admin", "super_admin"]);
  const { error } = await supabase.rpc("order_record_return", {
    p_order_id: value.orderId,
    p_items: items,
    p_reason: value.reason || undefined,
    p_note: value.note || undefined,
    p_money: value.money,
    p_refund: refund,
    p_account: value.account || undefined,
    p_courier: courier,
    p_seen_refunded: value.seenRefunded,
    p_seen_courier: value.seenCourier,
  });
  if (error) return fail(error.message);

  revalidatePath("/[locale]/admin", "layout");
  const query = new URLSearchParams({
    success: items.length
      ? ar ? "اتسجل المرتجع. القطع مستنية الفحص في الورشة." : "Return recorded. The pieces are waiting to be checked in the Workshop."
      : ar ? "اتسجل في الحسابات." : "Recorded in the accounts.",
  });
  if (value.currentFilter) query.set("status", value.currentFilter);
  if (value.currentPage > 1) query.set("page", String(value.currentPage));
  redirect(`/${locale}/admin/orders?${query}`);
}
