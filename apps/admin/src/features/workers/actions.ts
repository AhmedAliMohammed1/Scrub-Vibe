"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { accounts, toMinor } from "@/features/money/format";
import { workshopError } from "@/features/workshop/labels";
import type { Locale } from "@/lib/i18n";
import { requireRoles } from "@/server/auth/roles";

const staff = () => requireRoles(["support", "warehouse", "admin", "super_admin"]);
const admin = () => requireRoles(["admin", "super_admin"]);

const id = z.coerce.number().int().positive();
/** A select left on "any" or "none" sends an empty string. */
const optionalId = z.preprocess((value) => (value === "" || value === undefined ? undefined : value), id.optional());
const pieces = z.coerce.number().int().min(1).max(1000);
const note = z.string().trim().max(500).default("");
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
/** Made when the form was drawn, so the same form arriving twice is saved once. */
const key = z.uuid().optional();

const localeOf = (data: FormData): Locale => (data.get("locale") === "ar" ? "ar" : "en");
const words = (locale: Locale, en: string, ar: string) => (locale === "ar" ? ar : en);

/** The screen the form was on. Only workshop addresses are followed. */
function backTo(data: FormData, locale: Locale) {
  const value = String(data.get("back") ?? "");
  const home = `/${locale}/admin/workshop`;
  return value === home || (value.startsWith(`${home}/`) && !value.includes("..")) || value.startsWith(`${home}?`) ? value : home;
}

function finish(path: string, key: "done" | "error", message: string): never {
  const url = new URL(path, "http://admin.local");
  url.searchParams.delete("done");
  url.searchParams.delete("error");
  url.searchParams.set(key, message);
  redirect(`${url.pathname}${url.search}`);
}

/** Runs one database change, then sends the person back with what happened. */
async function save(
  data: FormData,
  schema: z.ZodType,
  run: (values: never) => PromiseLike<{ error: { message: string } | null }>,
  done: [en: string, ar: string],
  invalid = "INVALID_QUANTITY",
) {
  const locale = localeOf(data);
  const back = backTo(data, locale);
  const parsed = schema.safeParse(Object.fromEntries(data));
  if (!parsed.success) finish(back, "error", workshopError(invalid, locale));
  const { error } = await run(parsed.data as never);
  if (error) finish(back, "error", workshopError(error.message, locale));
  revalidatePath("/[locale]/admin", "layout");
  finish(back, "done", words(locale, ...done));
}

/** An amount box: a plain number in pounds, returned in piasters. */
const amount = z.string().transform((value, context) => {
  const minor = toMinor(value);
  if (minor === null) {
    context.addIssue({ code: "custom", message: "INVALID_AMOUNT" });
    return z.NEVER;
  }
  return minor;
});
/** The same, but an empty box means "no price given". */
const optionalAmount = z.preprocess((value) => (String(value ?? "").trim() === "" ? undefined : value), amount.optional());

export async function saveWorkerAction(data: FormData) {
  const { supabase } = await admin();
  // Only the edit form has the "still working with us" box.
  const active = data.has("hasActive") ? data.get("active") === "on" : true;
  await save(
    data,
    z.object({ id: optionalId, name: z.string().trim().min(1).max(80), phone: z.string().trim().max(30).default(""), note }),
    (v: { id?: number; name: string; phone: string; note: string }) =>
      supabase.rpc("workshop_save_worker", { p_id: v.id ?? null, p_name: v.name, p_phone: v.phone, p_note: v.note, p_active: active }),
    ["Worker saved.", "العامل اتحفظ."],
    "NAME_REQUIRED",
  );
}

export async function saveJobAction(data: FormData) {
  const { supabase } = await admin();
  const active = data.has("hasActive") ? data.get("active") === "on" : true;
  await save(
    data,
    z.object({ id: optionalId, nameAr: z.string().trim().max(60).default(""), nameEn: z.string().trim().max(60).default(""), rate: optionalAmount }),
    (v: { id?: number; nameAr: string; nameEn: string; rate?: number }) =>
      supabase.rpc("workshop_save_job", { p_id: v.id ?? null, p_name_ar: v.nameAr, p_name_en: v.nameEn, p_rate: v.rate ?? 0, p_active: active }),
    ["Saved.", "اتحفظ."],
    "INVALID_AMOUNT",
  );
}

export async function deleteJobAction(data: FormData) {
  const { supabase } = await admin();
  await save(
    data,
    z.object({ id }),
    (v: { id: number }) => supabase.rpc("workshop_delete_job", { p_id: v.id }),
    ["Deleted.", "اتمسحت."],
    "JOB_NOT_FOUND",
  );
}

export async function saveRateAction(data: FormData) {
  const { supabase } = await admin();
  await save(
    data,
    z.object({ job: id, worker: optionalId, product: optionalId, rate: optionalAmount }),
    (v: { job: number; worker?: number; product?: number; rate?: number }) =>
      supabase.rpc("workshop_save_rate", { p_job: v.job, p_rate: v.rate, p_worker: v.worker, p_product: v.product }),
    ["Price saved.", "السعر اتحفظ."],
    "INVALID_AMOUNT",
  );
}

export async function payWorkerAction(data: FormData) {
  const { supabase } = await admin();
  await save(
    data,
    z.object({ worker: id, amount, account: z.enum(accounts), date, note, key }),
    (v: { worker: number; amount: number; account: (typeof accounts)[number]; date: string; note: string; key?: string }) =>
      supabase.rpc("workshop_pay", { p_worker: v.worker, p_amount: v.amount, p_account: v.account, p_date: v.date, p_note: v.note, p_key: v.key }),
    ["Payment recorded.", "الدفعة اتسجلت."],
    "INVALID_AMOUNT",
  );
}

export async function cancelPaymentAction(data: FormData) {
  const { supabase } = await admin();
  await save(data, z.object({ id }), (v: { id: number }) => supabase.rpc("money_void_entry", { p_id: v.id }), [
    "Payment cancelled.",
    "الدفعة اتلغت.",
  ]);
}

export async function addEntryAction(data: FormData) {
  const { supabase } = await admin();
  const bonus = data.get("kind") !== "piece";
  await save(
    data,
    z.object({
      worker: id,
      kind: z.enum(["piece", "bonus", "deduction"]),
      date,
      job: optionalId,
      variant: optionalId,
      quantity: pieces.default(1),
      rate: optionalAmount,
      note,
      key,
    }),
    (v: { worker: number; kind: string; date: string; job?: number; variant?: number; quantity: number; rate?: number; note: string; key?: string }) =>
      supabase.rpc("workshop_add_entry", {
        p_worker: v.worker,
        p_kind: v.kind,
        p_done_on: v.date,
        p_job: v.job,
        p_variant_id: v.variant,
        p_quantity: v.quantity,
        p_rate: v.rate,
        p_note: v.note,
        p_key: v.key,
      }),
    ["Added.", "اتضاف."],
    bonus ? "INVALID_AMOUNT" : "INVALID_QUANTITY",
  );
}

export async function editWorkAction(data: FormData) {
  const { supabase } = await admin();
  await save(
    data,
    z.object({ id, quantity: pieces, rate: amount }),
    (v: { id: number; quantity: number; rate: number }) =>
      supabase.rpc("workshop_edit_work", { p_id: v.id, p_quantity: v.quantity, p_rate: v.rate }),
    ["Changed.", "اتعدّل."],
  );
}

export async function priceUnpricedAction(data: FormData) {
  const locale = localeOf(data);
  const back = backTo(data, locale);
  const { supabase } = await admin();
  const { data: count, error } = await supabase.rpc("workshop_price_unpriced");
  if (error) finish(back, "error", workshopError(error.message, locale));
  revalidatePath("/[locale]/admin", "layout");
  finish(back, "done", words(locale, `Entries priced: ${count}.`, `اتسعّر: ${count}.`));
}

export async function removeWorkAction(data: FormData) {
  const { supabase } = await staff();
  await save(data, z.object({ id }), (v: { id: number }) => supabase.rpc("workshop_remove_work", { p_id: v.id }), [
    "Removed.",
    "اتشال.",
  ]);
}

export async function assignWorkAction(data: FormData) {
  const { supabase } = await staff();
  await save(
    data,
    z.object({
      source: z.enum(["order", "sale"]),
      ref: z.string().min(1).max(40),
      variant: optionalId,
      worker: id,
      job: id,
      quantity: pieces,
      rate: optionalAmount,
      note,
      key,
    }),
    (v: { source: string; ref: string; variant?: number; worker: number; job: number; quantity: number; rate?: number; note: string; key?: string }) =>
      supabase.rpc("workshop_assign", {
        p_source: v.source,
        p_ref: v.ref,
        p_variant_id: v.variant ?? null,
        p_worker: v.worker,
        p_job: v.job,
        p_quantity: v.quantity,
        p_rate: v.rate,
        p_note: v.note,
        p_key: v.key,
      }),
    ["Worker added.", "العامل اتضاف."],
  );
}
