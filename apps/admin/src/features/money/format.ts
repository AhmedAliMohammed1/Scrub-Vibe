import type { Locale } from "@/lib/i18n";

export const accounts = ["cash", "vodafone_cash", "instapay", "courier"] as const;
export type MoneyAccount = (typeof accounts)[number];

const accountNames: Record<MoneyAccount, [en: string, ar: string]> = {
  cash: ["Cash", "كاش"],
  vodafone_cash: ["Vodafone Cash", "فودافون كاش"],
  instapay: ["InstaPay / Bank", "إنستاباي / بنك"],
  courier: ["With the courier", "عند شركة الشحن"],
};

export const channels = ["instagram", "facebook", "whatsapp", "tiktok", "store", "other"] as const;
export type SaleChannel = (typeof channels)[number];

const channelNames: Record<SaleChannel | "website", [string, string]> = {
  instagram: ["Instagram", "إنستجرام"],
  facebook: ["Facebook", "فيسبوك"],
  whatsapp: ["WhatsApp", "واتساب"],
  tiktok: ["TikTok", "تيك توك"],
  store: ["In person", "بيع مباشر"],
  other: ["Other", "أخرى"],
  website: ["Website", "الموقع"],
};

const kindNames: Record<string, [string, string]> = {
  sale_payment: ["Sale money", "فلوس بيع"],
  courier_fee: ["Courier fee", "مصاريف شحن"],
  refund: ["Refund to customer", "فلوس رجعت للعميل"],
  expense: ["Expense", "مصروف"],
  purchase: ["Buying stock", "شراء بضاعة"],
  other_income: ["Other income", "دخل تاني"],
  partner_withdrawal: ["Partner took money", "سحب شريك"],
  partner_deposit: ["Partner added money", "إضافة من شريك"],
  worker_payment: ["Paid a worker", "دفع لعامل"],
  opening: ["Opening balance", "رصيد البداية"],
  adjustment: ["Count difference", "فرق الجرد"],
  transfer: ["Moved between places", "تحويل"],
};

export const accountName = (account: string, locale: Locale) =>
  accountNames[account as MoneyAccount]?.[locale === "ar" ? 1 : 0] ?? account;
export const channelName = (channel: string, locale: Locale) =>
  channelNames[channel as SaleChannel]?.[locale === "ar" ? 1 : 0] ?? channel;
export const kindName = (kind: string, locale: Locale) => kindNames[kind]?.[locale === "ar" ? 1 : 0] ?? kind;

/** Exact amounts: piasters are shown whenever there are any. */
export function money(minor: number, locale: Locale) {
  const value = Math.round(minor) / 100;
  return new Intl.NumberFormat(locale === "ar" ? "ar-EG" : "en-EG", {
    style: "currency",
    currency: "EGP",
    minimumFractionDigits: Number.isInteger(value) ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(value);
}

/**
 * What a person types into a money box, in piasters. Accepts Arabic digits and
 * thousands separators. Returns null for anything that is not a plain amount.
 */
export function toMinor(input: string): number | null {
  const text = input
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x660))
    .replace(/[۰-۹]/g, (digit) => String(digit.charCodeAt(0) - 0x6f0))
    .replace(/٫/g, ".")
    .replace(/[,٬\s]/g, "");
  if (!/^(\d+(\.\d{0,2})?|\.\d{1,2})$/.test(text)) return null;
  const minor = Math.round(Number(text) * 100);
  return minor <= 10_000_000_000 ? minor : null;
}

/** Piasters back to what belongs in a money box. */
export const fromMinor = (minor: number | null | undefined) =>
  minor === null || minor === undefined ? "" : String(Math.round(minor) / 100);

export function day(date: string, locale: Locale) {
  return new Intl.DateTimeFormat(locale === "ar" ? "ar-EG" : "en-EG", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${date}T00:00:00Z`));
}

/** A typed name keeps its own direction inside Arabic or English text. */
export const isolate = (text: string) => `\u2068${text}\u2069`;

/** What the courier will take to bring an order back, from the items staff chose. */
export function returnCharge(items: { amount: number | null; paidToCourier: boolean }[], courierOut: number) {
  return items.reduce((total, item) => total + (item.paidToCourier ? (item.amount ?? courierOut) : 0), 0);
}
