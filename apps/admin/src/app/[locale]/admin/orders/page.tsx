import { sleeveName } from "@/features/catalog/sleeves";
import type { Metadata, Route } from "next";
import Image from "next/image";
import Link from "next/link";
import {
  Banknote,
  CircleDollarSign,
  Clock3,
  MessageCircle,
  PackageCheck,
  ShoppingCart,
  Truck,
} from "lucide-react";
import { notFound } from "next/navigation";
import { updateOrderAction } from "@/features/orders/admin-actions";
import { getPaymobConfigurationStatus } from "@/features/checkout/paymob";
import { getRecoveryStats } from "@/features/cart-recovery/repository";
import type { TrackedOrder } from "@/features/orders/types";
import { isLocale } from "@/lib/i18n";
import { formatMoney } from "@/lib/money";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireRoles } from "@/server/auth/roles";
import { isolate } from "@/features/money/format";
import type { Summary } from "@/features/workers/types";
import { PaginationNav } from "@/components/ui/pagination-nav";
import { Fold, PageHeader } from "@/components/admin/ui";
import { orderLabel } from "@/features/orders/labels";
import { shownStatus } from "@/features/orders/status-words";
import { toLocalPhone } from "@/features/checkout/validation";
import { NextStep } from "@/features/orders/next-step";
import { payFullLabel, splitDiscount } from "@/features/promotions/pay-full";
import { canStillChange, orderWhatsappUrl, type ProductPicture, type WhatsappOrder } from "@/features/orders/whatsapp";
import { getPagination, parsePage } from "@/lib/pagination";

export const metadata: Metadata = {
  title: "Orders | Scrub Vibe Admin",
  robots: { index: false, follow: false },
};

type AdminOrder = Omit<TrackedOrder, "order_items"> & {
  order_items: WhatsappOrder["order_items"];
  email: string | null;
  street_address: string;
  building: string | null;
  floor: string | null;
  apartment: string | null;
  landmark: string | null;
  customer_notes: string | null;
  payment_proofs: {
    id: string;
    storage_path: string;
    amount_minor: number;
    status: string;
    review_note: string | null;
    created_at: string;
  }[];
};

type WebhookEvent = {
  id: number;
  provider_event_id: string;
  transaction_id: string | null;
  outcome: string;
  error_code: string | null;
  received_at: string;
};

const statuses: TrackedOrder["status"][] = [
  "awaiting_payment",
  "payment_review",
  "confirmed",
  "processing",
  "ready_to_ship",
  "shipped",
  "out_for_delivery",
  "delivered",
  "partially_returned",
  "cancelled",
  "returned",
];
const paymentStatuses: TrackedOrder["payment_status"][] = [
  "pending",
  "proof_submitted",
  "paid",
  "partially_refunded",
  "rejected",
  "failed",
  "cod_due",
  "cod_collected",
  "refunded",
];
/** The screens staff actually work from, each covering one or more statuses. */
const views: { key: string; statuses: TrackedOrder["status"][]; toMake?: boolean; en: string; ar: string }[] = [
  { key: "receipts", statuses: ["payment_review"], en: "Check or confirm", ar: "مراجعة وتأكيد" },
  { key: "to_make", statuses: ["confirmed", "processing", "ready_to_ship"], toMake: true, en: "To make", ar: "للتصنيع" },
  { key: "to_ship", statuses: ["confirmed", "processing", "ready_to_ship"], toMake: false, en: "To send", ar: "للشحن" },
  { key: "on_the_way", statuses: ["shipped", "out_for_delivery"], en: "On the way", ar: "في الطريق" },
  { key: "returned", statuses: ["returned", "partially_returned"], en: "Came back", ar: "رجع" },
  { key: "delivered", statuses: ["delivered"], en: "Delivered", ar: "تم التسليم" },
];

const ORDERS_PER_PAGE = 10;

export default async function AdminOrdersPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{
    status?: string;
    page?: string;
    error?: string;
    success?: string;
    q?: string;
  }>;
}) {
  const [{ locale }, query] = await Promise.all([params, searchParams]);
  if (!isLocale(locale)) notFound();
  const { supabase } = await requireRoles(["support", "warehouse", "admin", "super_admin"]);
  const admin = createAdminClient();
  const selectedView = views.find((view) => view.key === query.status);
  // Old links that name a single status still work.
  const selectedStatuses =
    selectedView?.statuses ??
    (statuses.includes(query.status as TrackedOrder["status"]) ? [query.status as TrackedOrder["status"]] : null);
  const selectedStatus = selectedStatuses ? query.status! : null;
  // A link from the accounts opens one order by its number.
  const orderNumber = typeof query.q === "string" ? query.q.trim().slice(0, 40) : "";
  let countRequest = admin
    .from("orders")
    .select("id", { count: "exact", head: true });
  if (selectedStatuses) countRequest = countRequest.in("status", selectedStatuses);
  if (selectedView?.toMake === true) countRequest = countRequest.gt("pieces_to_make", 0);
  if (selectedView?.toMake === false) countRequest = countRequest.eq("pieces_to_make", 0);
  if (orderNumber) countRequest = countRequest.eq("order_number", orderNumber);
  const countResult = await countRequest;
  if (countResult.error) throw new Error("Orders could not be counted.");
  const pagination = getPagination(
    countResult.count ?? 0,
    parsePage(query.page),
    ORDERS_PER_PAGE,
  );
  let request = admin
    .from("orders")
    .select(
      `
    *, order_items(*), order_status_history(id, status, payment_status, note, created_at),
    payment_proofs(id, storage_path, amount_minor, status, review_note, created_at)
  `,
    )
    .order("created_at", { ascending: false })
    .order("id", { referencedTable: "order_items" });
  if (selectedStatuses) request = request.in("status", selectedStatuses);
  if (selectedView?.toMake === true) request = request.gt("pieces_to_make", 0);
  if (selectedView?.toMake === false) request = request.eq("pieces_to_make", 0);
  if (orderNumber) request = request.eq("order_number", orderNumber);
  request = request.range(pagination.from, pagination.to);
  const [ordersResult, webhookResult, recoveryStats] = await Promise.all([
    request,
    admin
      .from("payment_webhook_events")
      .select(
        "id, provider_event_id, transaction_id, outcome, error_code, received_at",
      )
      .order("received_at", { ascending: false })
      .limit(10),
    getRecoveryStats().catch((err) => {
      console.error("[admin/orders] Failed to load recovery stats:", err);
      return {
        totalSent: 0,
        totalRecovered: 0,
        recoveryRatePercent: 0,
        recoveredRevenueMinor: 0,
        byStage: {
          firstReminder: { sent: 0, recovered: 0 },
          secondReminder: { sent: 0, recovered: 0 },
          discountOffer: { sent: 0, recovered: 0 },
        },
      };
    }),
  ]);
  const { data, error } = ordersResult;
  if (error) throw new Error("Orders could not be loaded.");
  const orders = data as unknown as AdminOrder[];
  // Names only are shown here; the pay behind them is on each order's own page.
  const { data: summaries } = await supabase.rpc("workshop_summaries", { p_orders: orders.map((order) => order.id) });
  const workedBy = new Map(((summaries ?? []) as unknown as Summary[]).map((item) => [item.ref, item.workers]));
  const webhookEvents = (webhookResult.data ?? []) as WebhookEvent[];
  const paymobStatus = getPaymobConfigurationStatus();
  // The WhatsApp message links the picture of the ordered colour.
  const productIds = [...new Set(orders.flatMap((order) => order.order_items.map((item) => item.product_id)).filter((id): id is number => id !== null))];
  const { data: pictureRows } = productIds.length
    ? await admin.from("product_images").select("id, product_id, colour_code, storage_path, products(status, published_at)").in("product_id", productIds).order("position").order("id")
    : { data: [] };
  // The short link on the shop only opens for a product visitors can see.
  const pictures: ProductPicture[] = (pictureRows ?? []).map(({ products: product, id, ...picture }) => ({
    ...picture,
    id: product?.status === "active" && product.published_at && new Date(product.published_at) <= new Date() ? id : null,
  }));
  const proofUrls = new Map<string, string>();
  await Promise.all(
    orders.flatMap((order) =>
      order.payment_proofs.map(async (proof) => {
        const { data: signed } = await admin.storage
          .from("payment-proofs")
          .createSignedUrl(proof.storage_path, 900);
        if (signed?.signedUrl) proofUrls.set(proof.id, signed.signedUrl);
      }),
    ),
  );
  const ar = locale === "ar";
  const paidOrders = orders.filter((order) =>
    ["paid", "cod_collected"].includes(order.payment_status),
  );
  const revenue = paidOrders.reduce((sum, order) => sum + order.total_minor, 0);
  const awaitingReview = orders.filter(
    (order) => order.payment_status === "proof_submitted",
  ).length;
  const fulfilmentQueue = orders.filter((order) =>
    ["confirmed", "processing", "ready_to_ship"].includes(order.status),
  ).length;

  return (
    <main className="min-w-0">
      <div className="mx-auto max-w-[1400px] px-4 py-5 lg:px-8">
        <PageHeader title={ar ? "الطلبات" : "Orders"} />
        {query.error && (
          <aside role="alert" className="mt-4 rounded-xs border border-rose-300 bg-rose-50 p-4 text-sm font-semibold text-rose-900">
            ⚠️ {query.error}
          </aside>
        )}
        {query.success && (
          <aside role="status" className="mt-4 rounded-xs border border-emerald-300 bg-emerald-50 p-4 text-sm font-semibold text-emerald-900">
            ✓ {query.success}
          </aside>
        )}
        <nav aria-label={ar ? "حالة الطلب" : "Order status"} className="no-scrollbar -mx-4 mt-4 flex gap-2 overflow-x-auto px-4 lg:mx-0 lg:px-0">
          {[null, ...views].map((view) => {
            const active = (view?.key ?? null) === selectedStatus;
            return (
              <Link
                key={view?.key ?? "all"}
                href={`/${locale}/admin/orders${view ? `?status=${view.key}` : ""}` as Route}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-11 shrink-0 items-center rounded-full px-4 text-sm font-semibold ${active ? "bg-[#073b36] text-white" : "border border-[var(--border-subtle)] bg-white"}`}
              >
                {view ? (ar ? view.ar : view.en) : ar ? "الكل" : "All"}
              </Link>
            );
          })}
        </nav>
        <div id="orders-list" className="mt-6 grid scroll-mt-6 gap-5">
          {orders.map((order) => (
            <article key={order.id} className="grid gap-4 rounded-xs border border-black/10 bg-white p-4 md:p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="text-lg font-bold">{order.customer_name}</h2>
                  <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-neutral-600">
                    <a href={`tel:${order.phone}`} dir="ltr" className="font-semibold underline">
                      {toLocalPhone(order.phone)}
                    </a>
                    <span dir="ltr">{order.order_number}</span>
                    <span>{new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }).format(new Date(order.created_at))}</span>
                  </p>
                </div>
                <div className="text-end">
                  <strong className="block font-serif text-2xl">{formatMoney(order.total_minor, locale)}</strong>
                  <span className="mt-1 flex flex-wrap justify-end gap-1">
                    <Tag value={orderLabel(shownStatus(order.status, order.payment_status), locale)} />
                    <Tag value={orderLabel(order.payment_status, locale)} />
                  </span>
                </div>
              </div>

                <a
                  href={orderWhatsappUrl(order, pictures, process.env.NEXT_PUBLIC_STOREFRONT_URL)}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={`${canStillChange(order.status) ? (ar ? "تأكيد على واتساب" : "Confirm on WhatsApp") : ar ? "واتساب" : "WhatsApp"} — ${order.customer_name}`}
                  className="inline-flex min-h-11 w-full touch-manipulation items-center justify-center gap-2 rounded-full bg-[#25d366] px-5 text-sm font-bold text-[#062f2b] transition-colors hover:bg-[#1fbe5a] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#062f2b] sm:w-auto sm:justify-self-start"
                >
                  <MessageCircle size={18} aria-hidden="true" />
                  {canStillChange(order.status) ? (ar ? "تأكيد على واتساب" : "Confirm on WhatsApp") : ar ? "واتساب" : "WhatsApp"}
                </a>

              <div className="grid gap-4 md:grid-cols-[1fr_1fr_auto]">
                <ul className="grid content-start gap-1 text-sm">
                  {order.order_items.map((item) => (
                    <li key={item.id}>
                      <strong>{item.quantity} × {ar ? item.title_ar : item.title_en}</strong>
                      <span className="text-neutral-600"> — {ar ? item.colour_ar : item.colour_en}، {item.size}{item.sleeve && <>، <strong>{sleeveName(item.sleeve, locale)}</strong></>}</span>
                      {["payment_review", "confirmed", "processing", "ready_to_ship"].includes(order.status) && (item.quantity > (item.allocated ?? item.quantity)) && (
                        <span className="ms-2 inline-block rounded-full bg-amber-100 px-2 text-xs font-bold text-amber-900">
                          {ar ? `يتصنع ${item.quantity - (item.allocated ?? 0)}` : `${item.quantity - (item.allocated ?? 0)} to make`}
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
                <div className="text-sm leading-6">
                  <address className="not-italic">
                    {[order.street_address, order.building, order.floor, order.apartment, order.landmark].filter(Boolean).join(" · ")}
                    <br />
                    {ar ? (order.shipping_city_name_ar ?? order.city) : (order.shipping_city_name_en ?? order.city)},{" "}
                    {ar ? (order.shipping_governorate_name_ar ?? order.governorate) : (order.shipping_governorate_name_en ?? order.governorate)}
                  </address>
                  <p className="font-bold">{orderLabel(order.payment_method, locale)}</p>
                  {order.payment_method === "cod" && (
                    <p>
                      {order.cod_deposit_minor > 0
                        ? `${ar ? "المقدم" : "Deposit"} ${formatMoney(order.cod_deposit_minor, locale)}`
                        : ar ? "من غير عربون" : "No deposit"} · {ar ? "الباقي عند الاستلام" : "collect"}{" "}
                      <strong>{formatMoney(order.cod_balance_due_minor, locale)}</strong>
                    </p>
                  )}
                  {order.customer_notes && (
                    <p className="border-s-4 border-amber-400 ps-3 font-semibold">{order.customer_notes}</p>
                  )}
                </div>
                {order.payment_proofs.length > 0 && (
                  <div className="flex flex-wrap content-start gap-2">
                    {order.payment_proofs.map((proof) => (
                      <a key={proof.id} href={proofUrls.get(proof.id)} target="_blank" rel="noreferrer" className="block w-36">
                        <span className="relative block aspect-[3/4] overflow-hidden rounded-xs border border-black/10 bg-black/5">
                          {proofUrls.get(proof.id) && (
                            <Image src={proofUrls.get(proof.id)!} alt={ar ? "إيصال الدفع" : "Payment receipt"} fill sizes="144px" unoptimized className="object-contain" />
                          )}
                        </span>
                        <span className="mt-1 block text-xs font-bold underline">
                          {ar ? "تكبير الإيصال" : "Open receipt"} · {formatMoney(proof.amount_minor, locale)}
                          {proof.status !== "pending" && ` · ${orderLabel(proof.status, locale)}`}
                        </span>
                      </a>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-x-4 text-sm">
                {workedBy.has(order.id) && (
                  <p>
                    <span className="text-neutral-600">{ar ? "اشتغل فيه: " : "Worked on by: "}</span>
                    <strong>{isolate(workedBy.get(order.id)!)}</strong>
                  </p>
                )}
                <Link href={`/${locale}/admin/workshop/job/order/${order.id}` as Route} className="inline-flex min-h-11 items-center font-bold underline">
                  {ar ? "العمال" : "Workers on this order"}
                </Link>
              </div>

              <NextStep order={order} locale={locale} filter={query.status ?? ""} page={pagination.currentPage} />

              <Fold
                title={ar ? "تغيير أي شيء آخر" : "Change something else"}
                hint={ar ? "إلغاء الطلب، رابط التتبع، ملاحظة للعميل…" : "Cancel the order, tracking link, note to the customer…"}
              >
                <p className="mb-4 text-sm text-neutral-600">
                  {[
                    order.shipping_zone_name_en && `${ar ? order.shipping_zone_name_ar : order.shipping_zone_name_en} · ${formatMoney(order.shipping_minor, locale)} · ${order.delivery_min_days}–${order.delivery_max_days} ${ar ? "أيام" : "days"}`,
                    splitDiscount(order).codeMinor > 0 && `${ar ? "كود الخصم" : "Discount code"} ${order.discount_code} (−${formatMoney(splitDiscount(order).codeMinor, locale)})`,
                    splitDiscount(order).payFullMinor > 0 && `${payFullLabel[locale]} (−${formatMoney(splitDiscount(order).payFullMinor, locale)})`,
                    order.order_items.map((item) => item.sku).join(", "),
                  ].filter(Boolean).join(" · ")}
                </p>
                <form
                  key={`${order.id}-${order.status}-${order.payment_status}-${order.shipment_number ?? ""}`}
                  action={updateOrderAction}
                  className="grid gap-3 sm:grid-cols-2"
                >
                  <input type="hidden" name="locale" value={locale} />
                  <input type="hidden" name="orderId" value={order.id} />
                  <input
                    type="hidden"
                    name="currentFilter"
                    value={query.status ?? ""}
                  />
                  <input
                    type="hidden"
                    name="currentPage"
                    value={pagination.currentPage}
                  />
                  {["cancelled", "partially_returned", "returned"].includes(
                    order.status,
                  ) ? (
                    <div className="grid gap-1">
                      <span className="text-xs font-bold">
                        {ar ? "حالة الطلب" : "Order status"}
                      </span>
                      <input type="hidden" name="status" value={order.status} />
                      <div className="flex h-10 items-center justify-between border border-neutral-300 bg-neutral-200/60 px-2 text-xs font-semibold text-neutral-700">
                        <span>{orderLabel(order.status, locale)}</span>
                        <span className="text-xs font-bold text-amber-800">
                          {ar ? "حالة نهائية (مغلق)" : "Terminal (Locked)"}
                        </span>
                      </div>
                      <span className="text-xs leading-3 text-neutral-500">
                        {ar
                          ? "لا يمكن إعادة فتح الطلب. القطع اللي رجعت بتتفحص من الورشة."
                          : "This order cannot be reopened. Pieces that came back are checked in the Workshop."}
                      </span>
                    </div>
                  ) : (
                    <label className="grid gap-1 text-xs font-bold">
                      {ar ? "حالة الطلب" : "Order status"}
                      <select
                        name="status"
                        defaultValue={order.status}
                        className="h-11 border bg-white px-2 text-base"
                      >
                        {statuses.filter((status) => status === order.status
                          // A return is recorded with "Did the order come back?", which asks why.
                          || (status === "returned" ? order.status === "partially_returned"
                            : status !== "partially_returned" || order.status === "delivered")).map((status) => (
                          <option key={status} value={status}>{orderLabel(status === order.status ? shownStatus(status, order.payment_status) : status, locale)}</option>
                        ))}
                      </select>
                    </label>
                  )}
                  <label className="grid gap-1 text-xs font-bold">
                    {ar ? "حالة الدفع" : "Payment status"}
                    <select
                      name="paymentStatus"
                      defaultValue={order.payment_status}
                      className="h-11 border bg-white px-2 text-base"
                    >
                      {paymentStatuses.map((status) => (
                        <option key={status} value={status}>{orderLabel(status, locale)}</option>
                      ))}
                    </select>
                  </label>
                  {order.payment_proofs.some((proof) => proof.status === "pending") && (
                    <label className="grid gap-1 text-xs font-bold">
                      {ar ? "قرار الإيصال" : "Proof decision"}
                      <select
                        name="proofStatus"
                        defaultValue=""
                        className="h-11 border bg-white px-2 text-base"
                      >
                        <option value="">
                          {ar ? "بدون تغيير" : "No change"}
                        </option>
                        <option value="approved">
                          {ar
                            ? "موافقة — تأكيد الطلب تلقائياً"
                            : "Approve — confirm order automatically"}
                        </option>
                        <option value="rejected">
                          {ar
                            ? "رفض — إبقاء الطلب للمراجعة"
                            : "Reject — keep order in review"}
                        </option>
                      </select>
                      <span className="normal-case leading-4 text-neutral-500">
                        {ar
                          ? "قرار الإيصال يحدد حالة الدفع والطلب تلقائياً لمنع التعارض."
                          : "A proof decision sets the correct payment and order statuses automatically."}
                      </span>
                    </label>
                  )}
                  <label className="grid gap-1 text-xs font-bold">
                    {ar ? "شركة الشحن" : "Courier"}
                    <input
                      name="courier"
                      defaultValue={order.courier ?? ""}
                      className="h-11 border bg-white px-2 text-base"
                    />
                  </label>
                  <label className="grid gap-1 text-xs font-bold">
                    {ar ? "رقم الشحنة" : "Shipment number"}
                    <input
                      name="shipmentNumber"
                      defaultValue={order.shipment_number ?? ""}
                      className="h-11 border bg-white px-2 text-base"
                    />
                  </label>
                  <label className="grid gap-1 text-xs font-bold">
                    {ar ? "رابط التتبع" : "Tracking URL"}
                    <input
                      name="trackingUrl"
                      type="url"
                      defaultValue={order.tracking_url ?? ""}
                      className="h-11 border bg-white px-2 text-base"
                    />
                  </label>
                  <label className="grid gap-1 text-xs font-bold">
                    {ar ? "ملاحظة للعميل" : "Customer update"}
                    <textarea
                      name="note"
                      maxLength={500}
                      className="min-h-20 border bg-white p-2 text-base"
                    />
                  </label>
                  <button className="flex h-12 items-center justify-center gap-2 self-end bg-[#073b36] text-sm font-bold text-white">
                    <Truck size={14} />
                    {ar ? "حفظ التحديث" : "Save update"}
                  </button>
                </form>
              </Fold>
            </article>
          ))}
        </div>
        {!orders.length && (
          <div className="mt-6 border border-dashed border-black/15 bg-white p-12 text-center text-sm text-neutral-500">
            {ar ? "لا توجد طلبات بهذه الحالة." : "No orders match this status."}
          </div>
        )}
        <PaginationNav
          locale={locale}
          pathname={`/${locale}/admin/orders`}
          searchParams={{ status: selectedStatus ?? undefined }}
          currentPage={pagination.currentPage}
          totalItems={pagination.totalItems}
          pageSize={ORDERS_PER_PAGE}
          anchor="orders-list"
          itemLabel={{ en: "orders", ar: "طلب" }}
          hideWhenSinglePage
          className="mt-6"
        />
        <details className="mt-6 rounded-xs border border-[var(--border-subtle)] bg-[var(--brand-surface)] px-4">
          <summary className="flex min-h-12 cursor-pointer items-center text-sm font-bold">
            {ar ? "الأرقام وتذكير السلات والدفع الإلكتروني" : "Numbers, cart reminders and card payments"}
          </summary>
          <div className="pb-4">
        <section className="mt-5 grid grid-cols-2 gap-3 xl:grid-cols-4">
          <Metric
            icon={CircleDollarSign}
            label={ar ? "إيراد الصفحة" : "Paid on this page"}
            value={formatMoney(revenue, locale)}
          />
          <Metric
            icon={Banknote}
            label={ar ? "متوسط المدفوع بالصفحة" : "Average paid order here"}
            value={formatMoney(paidOrders.length ? Math.round(revenue / paidOrders.length) : 0, locale)}
          />
          <Metric icon={Clock3} label={ar ? "إيصالات للمراجعة" : "Receipts to check here"} value={awaitingReview.toString()} alert={awaitingReview > 0} />
          <Metric icon={PackageCheck} label={ar ? "للتجهيز" : "To send, on this page"} value={fulfilmentQueue.toString()} />
        </section>
        <section className="mt-5 border border-[#0e7468]/30 bg-white p-5 md:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-black/10 pb-4">
            <div className="flex items-center gap-2">
              <ShoppingCart size={20} className="text-[#0e7468]" />
              <h2 className="font-serif text-2xl text-[#062f2b]">
                {ar ? "استعادة السلات المتروكة" : "Abandoned cart recovery"}
              </h2>
            </div>
            <span className="bg-[#dce9e5] px-3 py-1 text-xs font-bold tracking-wider text-[#073b36]">
              {ar
                ? `نسبة الاستعادة: ${recoveryStats.recoveryRatePercent}٪`
                : `Recovery rate: ${recoveryStats.recoveryRatePercent}%`}
            </span>
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="border border-black/5 bg-[#f4f7f4] p-4">
              <p className="text-xs font-bold text-neutral-500">
                {ar ? "تذكيرات مرسلة" : "Reminders sent"}
              </p>
              <strong className="mt-1 block font-serif text-2xl text-[#062f2b]">
                {recoveryStats.totalSent}
              </strong>
            </div>
            <div className="border border-black/5 bg-[#f4f7f4] p-4">
              <p className="text-xs font-bold text-neutral-500">
                {ar ? "سلات مستعادة" : "Carts recovered"}
              </p>
              <strong className="mt-1 block font-serif text-2xl text-[#0e7468]">
                {recoveryStats.totalRecovered}
              </strong>
            </div>
            <div className="border border-black/5 bg-[#f4f7f4] p-4">
              <p className="text-xs font-bold text-neutral-500">
                {ar ? "إيراد مسترد" : "Recovered revenue"}
              </p>
              <strong className="mt-1 block font-serif text-2xl text-[#062f2b]">
                {formatMoney(recoveryStats.recoveredRevenueMinor, locale)}
              </strong>
            </div>
            <div className="border border-black/5 bg-[#f4f7f4] p-4">
              <p className="text-xs font-bold text-neutral-500">
                {ar ? "المراحل" : "Stage breakdown"}
              </p>
              <p className="mt-1 text-xs leading-5 text-neutral-600">
                1st (2h): {recoveryStats.byStage.firstReminder.sent} · 2nd
                (24h): {recoveryStats.byStage.secondReminder.sent} · 3rd (48h):{" "}
                {recoveryStats.byStage.discountOffer.sent}
              </p>
            </div>
          </div>
        </section>

        <section
          className={`mt-5 border p-5 ${paymobStatus.configured ? "border-emerald-300 bg-emerald-50" : "border-amber-300 bg-amber-50"}`}
        >
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-xs font-bold text-neutral-500">
                Paymob
              </p>
              <h2 className="mt-2 font-serif text-3xl">
                {paymobStatus.configured
                  ? ar
                    ? "جاهز للاختبار"
                    : "Ready for testing"
                  : ar
                    ? "متوقف بأمان"
                    : "Safely on hold"}
              </h2>
              <p className="mt-2 text-xs text-neutral-600">
                {paymobStatus.configured
                  ? ar
                    ? "كل الإعدادات موجودة. أكمل اختبار Paymob التجريبي قبل استقبال مدفوعات حقيقية."
                    : "All settings are present. Complete a Paymob sandbox acceptance test before taking live payments."
                  : ar
                    ? "لن يظهر Paymob للعملاء حتى تكتمل كل المفاتيح المطلوبة."
                    : "Paymob stays hidden from customers until every required setting is present."}
              </p>
            </div>
            {!paymobStatus.configured && (
              <div className="max-w-xl text-xs">
                <strong>{ar ? "الإعدادات الناقصة" : "Missing settings"}</strong>
                <p className="mt-1 font-mono text-xs leading-5">
                  {paymobStatus.missing.join(" · ")}
                </p>
              </div>
            )}
          </div>
          {webhookEvents.length > 0 && (
            <div className="mt-5 border-t border-black/10 pt-4">
              <p className="text-xs font-bold">
                {ar ? "آخر إشعارات Paymob" : "Recent Paymob callbacks"}
              </p>
              <div className="mt-2 grid gap-2">
                {webhookEvents.map((event) => (
                  <p
                    key={event.id}
                    className="flex flex-wrap justify-between gap-2 text-xs"
                  >
                    <span className="font-mono">
                      {event.transaction_id ?? event.provider_event_id}
                    </span>
                    <span>
                      {event.outcome}
                      {event.error_code ? ` · ${event.error_code}` : ""} ·{" "}
                      {new Intl.DateTimeFormat(locale, {
                        dateStyle: "short",
                        timeStyle: "short",
                      }).format(new Date(event.received_at))}
                    </span>
                  </p>
                ))}
              </div>
            </div>
          )}
        </section>
          </div>
        </details>
      </div>
    </main>
  );
}

function Metric({
  icon: Icon,
  label,
  value,
  alert,
}: {
  icon: typeof Clock3;
  label: string;
  value: string;
  alert?: boolean;
}) {
  return (
    <article
      className={`rounded-xs border p-4 ${alert ? "border-amber-300 bg-amber-50" : "border-black/10 bg-white"}`}
    >
      <Icon size={19} className="text-[#0e7468]" />
      <p className="mt-2 text-xs font-bold text-neutral-500">
        {label}
      </p>
      <strong className="mt-1 block font-serif text-2xl">
        {value}
      </strong>
    </article>
  );
}
function Tag({ value }: { value: string }) {
  return (
    <span className="rounded-full bg-[#dce9e5] px-2 py-1 text-xs font-bold text-[#073b36]">
      {value}
    </span>
  );
}
