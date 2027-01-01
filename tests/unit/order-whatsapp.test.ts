import { describe, expect, it } from "vitest";
import { orderMessage, orderWhatsappUrl, type ProductPicture, type WhatsappOrder } from "@/features/orders/whatsapp";

const item = {
  id: 1, sku: "SV-1-M-LONG", product_id: 7, colour_code: "wine",
  title_en: "Design 1 set", title_ar: "طقم تصميم ١", colour_en: "Wine", colour_ar: "نبيتي",
  size: "M", sleeve: "long", image_url: "https://shop.example/first.jpg",
  unit_price_minor: 90000, quantity: 2, line_total_minor: 180000,
  cod_deposit_unit_minor: 10000, cod_deposit_line_minor: 20000,
};

const order = (changes: Partial<WhatsappOrder> = {}): WhatsappOrder => ({
  id: "o1", order_number: "SV-TEST-1", customer_name: "منى أحمد", phone: "+201000000000",
  governorate: "Cairo", city: "Nasr City",
  shipping_zone_name_en: null, shipping_zone_name_ar: null,
  shipping_governorate_name_en: "Cairo", shipping_governorate_name_ar: "القاهرة",
  shipping_city_name_en: "Nasr City", shipping_city_name_ar: "مدينة نصر",
  shipping_base_minor: 6000, shipping_discount_minor: 0, cod_surcharge_minor: 0,
  delivery_min_days: 2, delivery_max_days: 4, make_days_min: 3, make_days_max: 5,
  status: "confirmed", payment_status: "cod_due", payment_method: "cod",
  cod_deposit_minor: 20000, cod_balance_due_minor: 166000, cod_deposit_method: "instapay",
  subtotal_minor: 180000, shipping_minor: 6000, discount_minor: 0, discount_code: null,
  discount_campaign_name_en: null, discount_campaign_name_ar: null, total_minor: 186000, currency: "EGP",
  shipment_number: null, courier: null, tracking_url: null,
  created_at: "2027-01-01T10:00:00Z", paid_at: null, shipped_at: null, delivered_at: null,
  street_address: "١٢ شارع التجربة", building: "5", floor: "2", apartment: "9", landmark: "جنب الصيدلية",
  customer_notes: "اتصلوا قبل الشحن",
  order_items: [item],
  order_status_history: [],
  ...changes,
});

const pictures: ProductPicture[] = [
  { product_id: 7, colour_code: "navy", storage_path: "https://shop.example/navy.jpg" },
  { product_id: 7, colour_code: "wine", storage_path: "https://shop.example/wine front.jpg" },
  { product_id: 7, colour_code: "wine", storage_path: "https://shop.example/wine-back.jpg" },
];

/** The amounts as the shop writes them in Arabic. */
const egp = (pounds: number) => new Intl.NumberFormat("ar-EG", { style: "currency", currency: "EGP", maximumFractionDigits: 0 }).format(pounds);

describe("order confirmation on WhatsApp", () => {
  it("names the pay-in-full discount apart from a code", () => {
    const message = orderMessage(order({ payment_method: "instapay", discount_code: "SAVE10", discount_minor: 27000, pay_full_discount_minor: 9000, total_minor: 159000 }), pictures);
    expect(message).toContain(`الخصم (SAVE10): ${egp(180)}`);
    expect(message).toContain(`خصم الدفع الكامل: ${egp(90)}`);
  });

  it("opens a chat with the number on the order, the message already typed", () => {
    const url = new URL(orderWhatsappUrl(order(), pictures));
    expect(url.origin + url.pathname).toBe("https://wa.me/201000000000");
    expect(url.searchParams.get("text")).toBe(orderMessage(order(), pictures));
  });

  it("writes everything the customer has to confirm, in Arabic", () => {
    const message = orderMessage(order(), pictures);
    for (const part of [
      "منى أحمد", "SV-TEST-1", "طقم تصميم ١", "اللون: نبيتي", "المقاس: M", "الكم: كم كامل", "العدد: 2",
      `سعر القطعة: ${egp(900)}`, `سعر المنتجات: ${egp(1800)}`, `الشحن: ${egp(60)}`, `الإجمالي: ${egp(1860)}`,
      "الدفع عند الاستلام", `المقدم: ${egp(200)} (وصلنا)`, `المطلوب عند الاستلام: ${egp(1660)}`,
      "١٢ شارع التجربة", "عمارة 5، الدور 2، شقة 9", "علامة مميزة: جنب الصيدلية", "مدينة نصر، القاهرة",
      "موبايل: 01000000000", "اتصلوا قبل الشحن", "5–9 أيام عمل", "«تأكيد»",
    ]) expect(message).toContain(part);
  });

  it("links the picture of the colour that was ordered, not the product's first picture", () => {
    const message = orderMessage(order(), pictures);
    expect(message).toContain("الصورة: https://shop.example/wine%20front.jpg");
    expect(message).not.toContain("navy.jpg");
    expect(message).not.toContain("first.jpg");
  });

  it("falls back to the order's picture, and puts the shop address before a shop path", () => {
    expect(orderMessage(order(), [])).toContain("https://shop.example/first.jpg");
    const local = order({ order_items: [{ ...item, image_url: "/images/a.png" }] });
    expect(orderMessage(local, [], "https://shop.example")).toContain("الصورة: https://shop.example/images/a.png");
    expect(orderMessage(local, [])).not.toContain("الصورة:");
  });

  it("never shows another colour's picture as the ordered one", () => {
    const first = { ...item, image_url: "https://shop.example/navy.jpg" };
    const onlyNavy = pictures.slice(0, 1);
    const marked = orderMessage(order({ order_items: [first] }), onlyNavy);
    expect(marked).not.toContain("الصورة:");
    expect(marked).toContain("*تنبيه:* الصورة دي للتصميم بس، ولونها مش لون أوردرك (نبيتي).\nصورة التصميم: https://shop.example/navy.jpg");
    // An order that kept no picture still gets the design's first one.
    expect(orderMessage(order({ order_items: [{ ...item, image_url: "" }] }), onlyNavy)).toContain("صورة التصميم: https://shop.example/navy.jpg");
    const general = { product_id: 7, colour_code: null, storage_path: "https://shop.example/group.jpg" };
    expect(orderMessage(order({ order_items: [first] }), [...onlyNavy, general])).toContain("الصورة: https://shop.example/group.jpg");
  });

  it("does not take a saved picture the product no longer has as the ordered colour", () => {
    const stale = { ...item, image_url: "https://shop.example/removed.jpg" };
    const message = orderMessage(order({ order_items: [stale] }), pictures.slice(0, 1));
    expect(message).toContain("صورة التصميم: https://shop.example/navy.jpg");
    expect(message).not.toContain("removed.jpg");
    // A product with no pictures left: the order's own is all there is.
    expect(orderMessage(order({ order_items: [stale] }), [])).toContain("الصورة: https://shop.example/removed.jpg");
  });

  it("links a picture by its short address on the shop", () => {
    const numbered = pictures.map((picture, index) => ({ ...picture, id: index + 1 }));
    expect(orderMessage(order(), numbered, "https://shop.example")).toContain("الصورة: https://shop.example/p/2\n");
    // Another colour's picture too, with its note.
    expect(orderMessage(order(), numbered.slice(0, 1), "https://shop.example")).toContain("صورة التصميم: https://shop.example/p/1\n");
    // Without the shop's address, or for a picture the shop does not show, the picture's own.
    expect(orderMessage(order(), numbered)).toContain("https://shop.example/wine%20front.jpg");
    expect(orderMessage(order(), pictures, "https://shop.example")).toContain("https://shop.example/wine%20front.jpg");
  });

  it("does not repeat the words a customer already typed in the address", () => {
    const message = orderMessage(order({ building: "عمارة 5", floor: "الدور الأرضي", apartment: "شقه 9", landmark: "علامة مميزة جنب المسجد" }), pictures);
    expect(message).toContain("عمارة 5، الدور الأرضي، شقه 9\nعلامة مميزة جنب المسجد");
    expect(message).not.toMatch(/عمارة عمارة|الدور الدور|شقة شق|مميزة: علامة/);
  });

  it("reads synonyms, vowel marks and abbreviations as already said", () => {
    const message = orderMessage(order({ building: "بناية ٥", floor: "د ٢", apartment: "شُقة ٩" }), pictures);
    expect(message).toContain("\nبناية ٥، د ٢، شُقة ٩\n");
    expect(orderMessage(order({ building: "ع ٥", apartment: "ش ٩" }), pictures)).toContain("\nع ٥، الدور 2، ش ٩\n");
    expect(orderMessage(order({ building: "رقم ٥", floor: "تالت", apartment: "9أ" }), pictures)).toContain("\nعمارة رقم ٥، الدور تالت، شقة 9أ\n");
  });

  it("knows one picture written as a path and as a full link", () => {
    const first = { ...item, image_url: "https://shop.example/images/navy.jpg" };
    const onlyNavy = [{ product_id: 7, colour_code: "navy", storage_path: "/images/navy.jpg" }];
    const message = orderMessage(order({ order_items: [first] }), onlyNavy, "https://shop.example");
    expect(message).not.toContain("الصورة:");
    expect(message).toContain("صورة التصميم: https://shop.example/images/navy.jpg");
  });

  it("leaves out what the order does not have", () => {
    const message = orderMessage(order({
      building: null, floor: null, apartment: null, landmark: null, customer_notes: null, shipping_minor: 0,
      order_items: [{ ...item, sleeve: null, colour_ar: null, size: null }],
    }), pictures);
    expect(message).toContain("الشحن: مجاني");
    for (const part of ["عمارة", "علامة مميزة", "ملاحظاتك", "الكم:", "اللون:", "المقاس:", "الخصم", "null", "undefined"])
      expect(message.split("لو كل حاجة")[0]).not.toContain(part);
  });

  it("shows the discount and how a paid-ahead order was paid", () => {
    const message = orderMessage(order({ payment_method: "instapay", payment_status: "paid", discount_minor: 5000, discount_code: "SAVE" }), pictures);
    expect(message).toContain(`الخصم (SAVE): ${egp(50)}`);
    expect(message).toContain("حالة الدفع: مدفوع");
    expect(message).not.toContain("المطلوب عند الاستلام");
  });

  it("does not say a deposit arrived before it was checked", () => {
    expect(orderMessage(order({ payment_status: "proof_submitted" }))).toContain("(الإيصال تحت المراجعة)");
    expect(orderMessage(order({ payment_status: "rejected" }))).toContain("(لسه ما وصلش)");
  });

  it("only asks for confirmation while the order can still change", () => {
    for (const status of ["shipped", "delivered", "cancelled", "returned"] as const) {
      const message = orderMessage(order({ status }), pictures);
      expect(message).toContain("دي تفاصيل أوردرك");
      expect(message).not.toContain("تأكيد");
      expect(message).not.toContain("مدة التوصيل");
    }
  });
});
