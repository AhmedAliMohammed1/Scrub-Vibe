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
} from "lucide-react";
import { notFound } from "next/navigation";
import { getPaymobConfigurationStatus } from "@/features/checkout/paymob";
import { getRecoveryStats } from "@/features/cart-recovery/repository";
import type { TrackedOrder } from "@/features/orders/types";
import { isLocale } from "@/lib/i18n";
import { formatMoney } from "@/lib/money";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireRoles } from "@/server/auth/roles";
import { isolate, money, type MoneyAccount } from "@/features/money/format";
import type { Summary } from "@/features/workers/types";
import { PaginationNav } from "@/components/ui/pagination-nav";
import { PageHeader } from "@/components/admin/ui";
import { orderLabel } from "@/features/orders/labels";
import { shownStatus } from "@/features/orders/status-words";
import { toLocalPhone } from "@/features/checkout/validation";
import { NextStep } from "@/features/orders/next-step";
import { OrderProgress, PaymentChip } from "@/features/orders/order-progress";
import { OrderTools } from "@/features/orders/order-tools";
import { ReturnForm, type ReturnLine, type ReturnMode } from "@/features/orders/return-form";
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
  shipped_at: string | null;
  delivered_at: string | null;
  updated_at: string;
  payment_proofs: {
    id: string;
    storage_path: string;
    amount_minor: number;
    status: string;
    review_note: string | null;
    created_at: string;
  }[];
};

/** What can still come back on an order; money is filled in for admins only. */
type ReturnContext = {
  ref: string;
  canMoney: boolean;
  left: Record<string, number>;
  openReturn: string | null;
  paid: number | null;
  refunded: number | null;
  courierBack: number | null;
  account: MoneyAccount | null;
  noRefund: boolean;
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
  const { data: contextRows, error: contextError } = await supabase.rpc("order_return_context", { p_orders: orders.map((order) => order.id) });
  if (contextError) throw new Error("Return details could not be loaded.");
  const returns = new Map(((contextRows ?? []) as unknown as ReturnContext[]).map((item) => [item.ref, item]));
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
            <article key={order.id} className="grid gap-4 rounded-2xl border border-black/10 bg-white p-4 shadow-sm md:p-6">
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
                    <span className="inline-flex items-center rounded-full bg-[#073b36] px-3 py-1 text-xs font-bold text-white">{orderLabel(shownStatus(order.status, order.payment_status), locale)}</span>
                    <PaymentChip locale={locale} status={order.payment_status} />
                  </span>
                </div>
              </div>

              <OrderProgress locale={locale} status={order.status} shipped={Boolean(order.shipped_at)} delivered={Boolean(order.delivered_at)} />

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

              <ReturnSection order={order} context={returns.get(order.id)} locale={locale} filter={query.status ?? ""} page={pagination.currentPage} />

              <OrderTools
                order={order}
                locale={locale}
                filter={query.status ?? ""}
                page={pagination.currentPage}
                details={[
                  order.shipping_zone_name_en && `${ar ? order.shipping_zone_name_ar : order.shipping_zone_name_en} · ${formatMoney(order.shipping_minor, locale)} · ${order.delivery_min_days}–${order.delivery_max_days} ${ar ? "أيام" : "days"}`,
                  splitDiscount(order).codeMinor > 0 && `${ar ? "كود الخصم" : "Discount code"} ${order.discount_code} (−${formatMoney(splitDiscount(order).codeMinor, locale)})`,
                  splitDiscount(order).payFullMinor > 0 && `${payFullLabel[locale]} (−${formatMoney(splitDiscount(order).payFullMinor, locale)})`,
                  order.order_items.map((item) => item.sku).join(", "),
                ].filter(Boolean).join(" · ")}
              />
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

/** Asks for the pieces and the money together, so the order, stock and accounts agree. */
function ReturnSection({ order, context, locale, filter, page }: { order: AdminOrder; context?: ReturnContext; locale: "en" | "ar"; filter: string; page: number }) {
  const ar = locale === "ar";
  if (!context || !["shipped", "out_for_delivery", "delivered", "partially_returned", "returned", "cancelled"].includes(order.status)) return null;
  if (context.openReturn)
    return (
      <Link href={`/${locale}/admin/commercial` as Route} className="flex min-h-11 items-center rounded-xl border border-amber-300 bg-amber-50 px-4 text-sm font-bold underline">
        {ar ? `العميل عنده طلب مرتجع مفتوح (${isolate(context.openReturn)}). خلّصه من هنا.` : `Open return request ${context.openReturn}. Finish it here.`}
      </Link>
    );

  // A piece is valued at what the customer paid for it, discounts taken off.
  const share = order.subtotal_minor > 0 ? (order.total_minor - order.shipping_minor) / order.subtotal_minor : 1;
  const lines: ReturnLine[] = order.order_items.map((item) => ({
    id: item.id,
    title: (ar ? item.title_ar : item.title_en) ?? "",
    detail: [ar ? item.colour_ar : item.colour_en, item.size, item.sleeve ? sleeveName(item.sleeve, locale) : ""].filter(Boolean).join(ar ? "، " : ", "),
    left: context.left[String(item.id)] ?? 0,
    unitMinor: Math.round(item.unit_price_minor * share),
  }));
  const leftTotal = lines.reduce((sum, line) => sum + line.left, 0);
  const pieces = order.order_items.reduce((sum, item) => sum + item.quantity, 0);
  const paid = context.paid ?? 0;
  const refunded = context.refunded ?? 0;
  const mode: ReturnMode =
    order.status === "shipped" || order.status === "out_for_delivery" ? "parcel"
    : order.status === "delivered" || (order.status === "partially_returned" && leftTotal > 0) ? "pieces"
    : "money";
  const back = order.status === "returned" || order.status === "partially_returned";
  // Something came back, the customer had paid, and nobody has said what happened with the money.
  const unsettled = context.canMoney && !context.noRefund && refunded === 0 && paid > 0 && (back || order.status === "cancelled");
  const settled = mode === "money" && (!context.canMoney || context.noRefund || refunded >= paid);

  const status = back && (
    <p className="text-sm font-semibold text-neutral-700">
      {order.status === "returned"
        ? ar ? `رجع الطلب كله (${pieces} قطعة)` : `The whole order came back (${pieces} pieces)`
        : leftTotal < pieces
          ? ar ? `رجع ${pieces - leftTotal} من ${pieces} قطعة` : `${pieces - leftTotal} of ${pieces} pieces came back`
          : ar ? "لسه ما اتسجلش أنهي قطعة رجعت" : "Which piece came back is not recorded yet"}
      {context.canMoney && refunded > 0 && (ar ? ` · رجع للعميل ${money(refunded, locale)}` : ` · ${money(refunded, locale)} given back`)}
    </p>
  );

  if (settled) return status || null;

  return (
    <div className="grid gap-2">
      {status}
      {unsettled && (
        <p role="status" className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-bold text-amber-900">
          {ar ? "الفلوس اللي رجعت للعميل لسه ما اتسجلتش في الحسابات. سجّلها من هنا." : "The money given back is not recorded in the accounts yet. Record it here."}
        </p>
      )}
      <ReturnForm
        key={`${order.id}-${order.status}-${leftTotal}-${refunded}`}
        locale={locale}
        orderId={order.id}
        filter={filter}
        page={page}
        mode={mode}
        lines={lines}
        canMoney={context.canMoney}
        paid={paid}
        refunded={refunded}
        courierBack={context.courierBack ?? 0}
        lockedAccount={context.account}
        open={unsettled}
        title={
          mode === "parcel" ? (ar ? "الشحنة رجعت؟" : "Did the parcel come back?")
          : mode === "money" ? (ar ? "سجّل الفلوس" : "Record the money")
          : back ? (ar ? "رجع حاجة تانية، أو هترجّع فلوس؟" : "Something else came back, or money to give?")
          : ar ? "العميل رجّع حاجة؟" : "Did the customer send something back?"
        }
        hint={
          mode === "money" ? (ar ? "المبلغ اللي رجّعته للعميل" : "What you gave back to the customer")
          : ar ? "القطع والفلوس في خطوة واحدة" : "Pieces and money in one step"
        }
      />
    </div>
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
