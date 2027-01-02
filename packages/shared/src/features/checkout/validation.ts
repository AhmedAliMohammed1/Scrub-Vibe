import { z } from "zod";

const egyptianPhone = /^\+20(10|11|12|15)[0-9]{8}$/;
const customerNamePart =
  /^\p{L}[\p{L}\p{M}]*(?:['’\-]\p{L}[\p{L}\p{M}]*)*\.?$/u;

export function normalizeCustomerName(value: string) {
  return value.normalize("NFKC").replace(/\s+/gu, " ").trim();
}

export function isReliableCustomerName(value: string) {
  const normalized = normalizeCustomerName(value);
  if (normalized.length < 3 || normalized.length > 120) return false;

  const parts = normalized.split(" ");
  return (
    parts.length >= 2 && parts.every((part) => customerNamePart.test(part))
  );
}

export const customerNameSchema = z
  .string()
  .transform(normalizeCustomerName)
  .superRefine((value, context) => {
    if (!isReliableCustomerName(value)) {
      context.addIssue({
        code: "custom",
        message:
          "Enter at least two name parts using letters, spaces, apostrophes, or hyphens.",
      });
    }
  });

/** Arabic keyboards type ٠-٩ (or ۰-۹); the rest of the code expects 0-9. */
export function toAsciiDigits(value: string) {
  return value.replace(/[\u0660-\u0669\u06f0-\u06f9]/g, (digit) =>
    String(digit.charCodeAt(0) & 0xf),
  );
}

export function normalizeEgyptianPhone(value: string) {
  let phone = toAsciiDigits(value).replace(/[^\d+]/g, "");
  if (phone.startsWith("0020")) phone = `+20${phone.slice(4)}`;
  else if (phone.startsWith("20")) phone = `+${phone}`;
  else if (phone.startsWith("0")) phone = `+20${phone.slice(1)}`;
  return egyptianPhone.test(phone) ? phone : null;
}

/**
 * "+201096733209" → "01096733209", the form wallet apps expect.
 * Anything else, such as an InstaPay address, is returned unchanged.
 */
export function toLocalPhone(value: string) {
  const mobile = /^[\d\s+()-]+$/.test(toAsciiDigits(value))
    ? normalizeEgyptianPhone(value)
    : null;
  return mobile ? `0${mobile.slice(3)}` : value;
}

export function matchEgyptianPhone(
  a?: string | null,
  b?: string | null,
): boolean {
  if (!a || !b) return false;
  const normA = normalizeEgyptianPhone(a);
  const normB = normalizeEgyptianPhone(b);
  if (normA && normB) return normA === normB;
  const digA = toAsciiDigits(a).replace(/\D/g, "").slice(-10);
  const digB = toAsciiDigits(b).replace(/\D/g, "").slice(-10);
  return digA.length >= 9 && digA === digB;
}

export const otpRequestSchema = z.object({
  phone: z.string().transform((value, context) => {
    const normalized = normalizeEgyptianPhone(value);
    if (!normalized) {
      context.addIssue({
        code: "custom",
        message: "Enter a valid Egyptian mobile number.",
      });
      return z.NEVER;
    }
    return normalized;
  }),
});

export const otpVerifySchema = otpRequestSchema.extend({
  code: z
    .string()
    .trim()
    .transform(toAsciiDigits)
    .pipe(z.string().regex(/^\d{4,8}$/)),
});

export const checkoutOrderSchema = z
  .object({
    verificationToken: z.string().max(200),
    locale: z.enum(["en", "ar"]),
    customerName: customerNameSchema,
    email: z.union([z.literal(""), z.email().max(254)]),
    phone: z.string().transform((value, context) => {
      const normalized = normalizeEgyptianPhone(value);
      if (!normalized) {
        context.addIssue({
          code: "custom",
          message: "Enter a valid Egyptian mobile number.",
        });
        return z.NEVER;
      }
      return normalized;
    }),
    governorateCode: z
      .string()
      .trim()
      .regex(/^[a-z0-9_]+$/)
      .max(80),
    cityCode: z
      .string()
      .trim()
      .regex(/^[a-z0-9_]+$/)
      .max(100),
    city: z.string().trim().max(100),
    streetAddress: z.string().trim().min(5).max(300),
    building: z.string().trim().max(50),
    floor: z.string().trim().max(30),
    apartment: z.string().trim().max(30),
    landmark: z.string().trim().max(200),
    customerNotes: z.string().trim().max(1000),
    /** Paid from "Buy now": the customer's bag was not part of this order. */
    buyNow: z.boolean().optional(),
    paymentMethod: z.enum(["cod", "vodafone_cash", "instapay", "paymob"]),
    codDepositMethod: z.union([
      z.literal(""),
      z.enum(["vodafone_cash", "instapay"]),
    ]),
    /** Cash on delivery with nothing paid first; the database checks it is allowed. */
    codWithoutDeposit: z.boolean().default(false),
    // What the checkout took off for paying in full; the database checks it against the offer.
    payFullDiscountMinor: z.number().int().min(0).max(100_000_000).default(0),
    discountCode: z
      .union([
        z.literal(""),
        z
          .string()
          .trim()
          .toUpperCase()
          .min(3)
          .max(32)
          .regex(/^[A-Z0-9][A-Z0-9_-]*$/),
      ])
      .default(""),
    items: z
      .array(
        z.object({
          variantId: z.string().regex(/^\d+$/),
          quantity: z.number().int().min(1).max(10),
        }),
      )
      .min(1)
      .max(30),
  })
  .superRefine((value, context) => {
    if (value.paymentMethod === "cod" && !value.codWithoutDeposit && !value.codDepositMethod) {
      context.addIssue({
        code: "custom",
        path: ["codDepositMethod"],
        message: "Choose how the COD deposit was paid.",
      });
    }
    if (value.cityCode === "other" && value.city.length < 2) {
      context.addIssue({
        code: "custom",
        path: ["city"],
        message: "Enter the city or district.",
      });
    }
  });

export type CheckoutOrderInput = z.infer<typeof checkoutOrderSchema>;
