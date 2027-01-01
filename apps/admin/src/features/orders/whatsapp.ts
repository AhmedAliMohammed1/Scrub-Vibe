import { sleeveName } from "@/features/catalog/sleeves";
import { toLocalPhone } from "@/features/checkout/validation";
import { orderLabel } from "@/features/orders/labels";
import type { TrackedOrder } from "@/features/orders/types";
import { payFullLabel, splitDiscount } from "@/features/promotions/pay-full";
import { formatMoney } from "@/lib/money";

/** An order as the staff list loads it: its items also say which product and colour they are. */
export type WhatsappOrder = Omit<TrackedOrder, "order_items"> & {
  customer_notes: string | null;
  order_items: (TrackedOrder["order_items"][number] & { product_id: number | null; colour_code: string | null })[];
};

/** `id` is given for a picture the shop shows, so it has a short address there (`/p/<id>`). */
export type ProductPicture = { product_id: number; colour_code: string | null; storage_path: string; id?: number | null };

/** The statuses where the customer can still change something. */
const BEFORE_SENDING: TrackedOrder["status"][] = ["awaiting_payment", "payment_review", "confirmed", "processing", "ready_to_ship"];

export function canStillChange(status: TrackedOrder["status"]) {
  return BEFORE_SENDING.includes(status);
}

/**
 * The picture of the colour that was ordered, or one of the product that is not of
 * any colour. An order keeps the product's first picture, which is often another
 * colour, and another colour could mislead the customer: then it is marked as a
 * picture of the design only, so the message can say so. Pictures must be in display order.
 */
function pictureOf(item: WhatsappOrder["order_items"][number], pictures: ProductPicture[], siteUrl?: string) {
  // Encodes spaces and Arabic file names, which would otherwise cut the link short.
  const full = (path: string | null | undefined) => {
    if (!path) return null;
    try {
      return new URL(path, siteUrl || undefined).href;
    } catch {
      return null; // A path on the shop with no shop address to put before it.
    }
  };
  // The short address on the shop where there is one, else the picture's own.
  const link = (picture: ProductPicture | undefined) =>
    picture && (picture.id && siteUrl ? full(`/p/${picture.id}`) : full(picture.storage_path));
  const ofProduct = pictures.filter((picture) => picture.product_id === item.product_id);
  const chosen = ofProduct.find((picture) => picture.colour_code === item.colour_code) ?? ofProduct.find((picture) => !picture.colour_code);
  const own = full(item.image_url);
  // With no picture of this colour, show the order's own one if the product still has it,
  // else the product's first. One the product no longer has is not trusted over those.
  const design = ofProduct.find((picture) => full(picture.storage_path) === own) ?? ofProduct[0];
  const url = link(chosen ?? design) ?? own;
  if (!url) return null;
  return { url, designOnly: !chosen && ofProduct.length > 0 };
}

/** Customers often type the word themselves ("عمارة 5"), so it is not written twice. */
function labelled(label: string, value: string, alreadySaid: RegExp) {
  // Without the vowel marks, so that "شُقة" is read as "شقة".
  return alreadySaid.test(value.replace(/\p{M}/gu, "")) ? value : `${label} ${value}`;
}

/** A word, short or long, then the number ("بناية ٥", "ع ٥") already says what the number is. "رقم ٥" does not. */
const WORD_THEN_NUMBER = "^(?!رقم)\\p{L}+\\.?\\s*\\p{Nd}";

function part(label: string, value: string, words: string) {
  return labelled(label, value, new RegExp(`${words}|${WORD_THEN_NUMBER}`, "u"));
}

function money(minor: number) {
  return formatMoney(minor, "ar");
}

function depositState(order: WhatsappOrder) {
  if (["cod_due", "cod_collected", "paid"].includes(order.payment_status)) return "وصلنا";
  if (order.payment_status === "proof_submitted") return "الإيصال تحت المراجعة";
  return "لسه ما وصلش";
}

function paymentLines(order: WhatsappOrder) {
  const method = `طريقة الدفع: ${orderLabel(order.payment_method, "ar")}`;
  if (order.payment_method !== "cod") return [method, `حالة الدفع: ${orderLabel(order.payment_status, "ar")}`];
  return [
    method,
    order.cod_deposit_minor > 0 && `المقدم: ${money(order.cod_deposit_minor)} (${depositState(order)})`,
    `*المطلوب عند الاستلام: ${money(order.cod_balance_due_minor)}*`,
  ];
}

/** The message staff send to check an order with the customer, always in Arabic. */
export function orderMessage(order: WhatsappOrder, pictures: ProductPicture[] = [], siteUrl?: string) {
  const open = canStillChange(order.status);
  const date = new Intl.DateTimeFormat("ar-EG", { dateStyle: "long", timeZone: "Africa/Cairo" }).format(new Date(order.created_at));

  const items = order.order_items.map((item, index) => {
    const picture = pictureOf(item, pictures, siteUrl);
    const sleeve = sleeveName(item.sleeve, "ar");
    return [
      `${index + 1}) *${item.title_ar}*`,
      [item.colour_ar && `اللون: ${item.colour_ar}`, item.size && `المقاس: ${item.size}`, sleeve && `الكم: ${sleeve}`].filter(Boolean).join(" | "),
      `العدد: ${item.quantity} | سعر القطعة: ${money(item.unit_price_minor)}`,
      picture && !picture.designOnly && `الصورة: ${picture.url}`,
      picture?.designOnly && `*تنبيه:* الصورة دي للتصميم بس، ولونها مش لون أوردرك${item.colour_ar ? ` (${item.colour_ar})` : ""}.\nصورة التصميم: ${picture.url}`,
    ].filter(Boolean).join("\n");
  });

  const address = [
    order.street_address,
    [
      order.building && part("عمارة", order.building, "عمار|بناي|برج|مبنى|مبني|فيلا"),
      order.floor && part("الدور", order.floor, "دور|طابق"),
      order.apartment && part("شقة", order.apartment, "شقة|شقه|مكتب|عيادة"),
    ].filter(Boolean).join("، "),
    order.landmark && labelled("علامة مميزة:", order.landmark, /علامة|علامه/),
    `${order.shipping_city_name_ar ?? order.city}، ${order.shipping_governorate_name_ar ?? order.governorate}`,
    `موبايل: ${toLocalPhone(order.phone)}`,
  ];

  const days = open && order.delivery_min_days && order.delivery_max_days
    ? `مدة التوصيل المتوقعة: ${order.delivery_min_days + (order.make_days_min ?? 0)}–${order.delivery_max_days + (order.make_days_max ?? 0)} أيام عمل`
    : null;

  const sections = [
    [
      `أهلاً ${order.customer_name}، معاك Scrub Vibe.`,
      open ? "ده ملخص أوردرك، ومحتاجين تأكيد حضرتك على التفاصيل قبل ما نبدأ التنفيذ." : "دي تفاصيل أوردرك.",
    ],
    [`*رقم الأوردر:* ${order.order_number}`, `التاريخ: ${date}`],
    ["*المنتجات*", items.join("\n\n")],
    [
      "*الحساب*",
      `سعر المنتجات: ${money(order.subtotal_minor)}`,
      `الشحن: ${order.shipping_minor > 0 ? money(order.shipping_minor) : "مجاني"}`,
      splitDiscount(order).codeMinor > 0 && `الخصم${order.discount_code ? ` (${order.discount_code})` : ""}: ${money(splitDiscount(order).codeMinor)}`,
      splitDiscount(order).payFullMinor > 0 && `${payFullLabel.ar}: ${money(splitDiscount(order).payFullMinor)}`,
      `*الإجمالي: ${money(order.total_minor)}*`,
      ...paymentLines(order),
    ],
    ["*عنوان التوصيل*", ...address],
    [order.customer_notes && `*ملاحظاتك:* ${order.customer_notes}`, days],
    [open
      ? "لو كل حاجة مظبوطة، محتاجين رد بكلمة «تأكيد». ولو فيه تعديل في المقاس أو اللون أو العنوان ابعتوه هنا."
      : "لو فيه أي سؤال إحنا معاك."],
  ];

  return sections.map((lines) => lines.filter(Boolean).join("\n")).filter(Boolean).join("\n\n");
}

/** Opens a chat with the number on the order, with the message already typed. Nothing is sent until staff press send. */
export function orderWhatsappUrl(order: WhatsappOrder, pictures: ProductPicture[] = [], siteUrl?: string) {
  return `https://wa.me/${order.phone.replace(/\D/g, "")}?text=${encodeURIComponent(orderMessage(order, pictures, siteUrl))}`;
}
