/** The discount for paying the whole order up front. The database has the final say; these mirror it. */
export type PayFullSettings = {
  enabled: boolean;
  /** Hundredths of a percent: 500 is 5%. */
  percentBp: number;
  startsAt: string | null;
  endsAt: string | null;
};

export type PayFullStatus = "off" | "scheduled" | "active" | "ended";

/** What the checkout needs while an offer is running. */
export type PayFullOffer = { percentBp: number; endsAt: string | null };

export const PAY_FULL_COLUMNS = "pay_full_enabled, pay_full_percent_bp, pay_full_starts_at, pay_full_ends_at";

export function payFullSettings(row: {
  pay_full_enabled: boolean;
  pay_full_percent_bp: number;
  pay_full_starts_at: string | null;
  pay_full_ends_at: string | null;
}): PayFullSettings {
  return {
    enabled: row.pay_full_enabled,
    percentBp: row.pay_full_percent_bp,
    startsAt: row.pay_full_starts_at,
    endsAt: row.pay_full_ends_at,
  };
}

export function payFullStatus(settings: PayFullSettings, now = new Date()): PayFullStatus {
  if (!settings.enabled || settings.percentBp <= 0) return "off";
  if (settings.endsAt && now >= new Date(settings.endsAt)) return "ended";
  if (settings.startsAt && now < new Date(settings.startsAt)) return "scheduled";
  return "active";
}

export function payFullOffer(settings: PayFullSettings, now = new Date()): PayFullOffer | null {
  return payFullStatus(settings, now) === "active"
    ? { percentBp: settings.percentBp, endsAt: settings.endsAt }
    : null;
}

/** A percentage of the products, rounded up to a whole pound. Same sum as the database. */
export function payFullDiscountMinor(productsMinor: number, percentBp: number) {
  const base = Math.max(0, productsMinor);
  return Math.min(base, Math.ceil((base * percentBp) / 1_000_000) * 100);
}

/** An order keeps one discount figure; this says which part came from where. */
export function splitDiscount(order: { discount_minor?: number | null; pay_full_discount_minor?: number | null }) {
  const payFullMinor = order.pay_full_discount_minor ?? 0;
  return { codeMinor: Math.max(0, (order.discount_minor ?? 0) - payFullMinor), payFullMinor };
}

export const payFullLabel = { ar: "خصم الدفع الكامل", en: "Pay-in-full discount" } as const;

export function percentText(percentBp: number) {
  return `${percentBp / 100}%`;
}

/** "2027-01-05T23:59", the Egyptian clock time, as a date-and-time field wants it. */
export function toCairoInput(iso: string | null) {
  if (!iso) return "";
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "Africa/Cairo",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(new Date(iso))
      .map((part) => [part.type, part.value]),
  );
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
}

export function formatCairo(iso: string, locale: "ar" | "en") {
  return new Intl.DateTimeFormat(locale === "ar" ? "ar-EG" : "en-GB", {
    timeZone: "Africa/Cairo",
    weekday: "long",
    day: "numeric",
    month: "long",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(iso));
}
