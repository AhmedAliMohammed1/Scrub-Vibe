import type { Metadata } from "next";
import type { Route } from "next";
import Link from "next/link";
import {
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  CheckCircle2,
  ChevronRight,
  Eye,
  Heart,
  ImageIcon,
  Lightbulb,
  Mail,
  MessageSquareText,
  MousePointerClick,
  PackageSearch,
  Plus,
  Receipt,
  Scissors,
  ShoppingBag,
  Sparkles,
  TriangleAlert,
  Truck,
  Undo2,
  Users,
} from "lucide-react";
import type { WorkshopBoard } from "@/features/workshop/types";
import { notFound } from "next/navigation";
import {
  MiniMetric,
  catalogueMetrics,
  productSelect,
  type AdminProduct,
} from "@/features/admin/product-list";
import { isLocale, type Locale } from "@/lib/i18n";
import { requireRoles } from "@/server/auth/roles";
import { createAdminClient } from "@/lib/supabase/admin";
import { Fold, PageHeader } from "@/components/admin/ui";

export const metadata: Metadata = {
  title: "Admin dashboard | Scrub Vibe",
  robots: { index: false, follow: false },
};

type AnalyticsSummary = {
  rangeDays: number;
  metrics: {
    pageViews: number;
    visitors: number;
    sessions: number;
    productViews: number;
    addToCarts: number;
    checkouts: number;
    wishlistAdds: number;
    newsletterSignups: number;
    instagramClicks: number;
    cartRate: number;
    checkoutRate: number;
  };
  previous: { pageViews: number; visitors: number; sessions: number };
  daily: { date: string; pageViews: number; visitors: number }[];
  topProducts: {
    id: number;
    title: string;
    product_views: number;
    add_to_carts: number;
    wishlist_adds: number;
  }[];
  topPages: { path: string; views: number; visitors: number }[];
  channels: { channel: string; visitors: number }[];
  devices: { device: string; visitors: number }[];
  locales: { locale: string; visitors: number }[];
};

const emptyAnalytics: AnalyticsSummary = {
  rangeDays: 30,
  metrics: {
    pageViews: 0,
    visitors: 0,
    sessions: 0,
    productViews: 0,
    addToCarts: 0,
    checkouts: 0,
    wishlistAdds: 0,
    newsletterSignups: 0,
    instagramClicks: 0,
    cartRate: 0,
    checkoutRate: 0,
  },
  previous: { pageViews: 0, visitors: 0, sessions: 0 },
  daily: [],
  topProducts: [],
  topPages: [],
  channels: [],
  devices: [],
  locales: [],
};

export default async function AdminPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{
    period?: string;
      }>;
}) {
  const [{ locale }, query] = await Promise.all([params, searchParams]);
  if (!isLocale(locale)) notFound();
  const period =
    query.period === "7" || query.period === "90" ? Number(query.period) : 30;
  const { supabase } = await requireRoles(["admin", "super_admin"]);

  const admin = createAdminClient();
  const [
    productsResult,
    analyticsResult,
    customerResult,
    subscriberResult,
    receipts,
    toShip,
    returns,
    reviews,
    workshopResult,
  ] = await Promise.all([
    supabase
      .from("products")
      .select(productSelect)
      .order("updated_at", { ascending: false }),
    supabase.rpc("admin_analytics_summary", { p_days: period }),
    supabase.from("profiles").select("id", { count: "exact", head: true }),
    supabase
      .from("newsletter_subscribers")
      .select("id", { count: "exact", head: true })
      .eq("is_active", true),
    admin
      .from("orders")
      .select("id", { count: "exact", head: true })
      // Receipts to check, and orders with no deposit waiting to be confirmed.
      .or("payment_status.eq.proof_submitted,and(status.eq.payment_review,payment_status.eq.cod_due)")
      .neq("status", "cancelled"),
    admin
      .from("orders")
      .select("id", { count: "exact", head: true })
      .in("status", ["confirmed", "processing", "ready_to_ship"])
      .eq("pieces_to_make", 0),
    admin
      .from("return_requests")
      .select("id", { count: "exact", head: true })
      .not("status", "in", "(completed,rejected,cancelled)"),
    admin
      .from("product_reviews")
      .select("id", { count: "exact", head: true })
      .eq("status", "pending"),
    supabase.rpc("workshop_board"),
  ]);

  if (productsResult.error) {
    throw new Error("The admin catalogue could not be loaded.");
  }

  const products = productsResult.data as unknown as AdminProduct[];
  const analytics = analyticsResult.error
    ? { ...emptyAnalytics, rangeDays: period }
    : (analyticsResult.data as unknown as AnalyticsSummary);

  const workshop = workshopResult.data as unknown as WorkshopBoard | null;
  const pieces = (rows: { quantity: number }[] = []) => rows.reduce((sum, row) => sum + row.quantity, 0);
  const metrics = catalogueMetrics(products);
  // Made to order, an empty shelf is normal and nothing is "running out".
  const catalogue = workshop?.settings.madeToOrder ? { ...metrics, lowStockVariants: 0 } : metrics;
  const insights = marketingInsights(
    locale,
    analytics,
    catalogue.lowStockVariants,
  );
  const ar = locale === "ar";

  return (
    <main className="min-w-0">
      <div className="mx-auto grid min-w-0 max-w-[1400px] gap-6 px-4 py-5 lg:px-8">
        <PageHeader
          title={ar ? "المطلوب منك الآن" : "What needs you now"}
          hint={ar ? "اضغط على أي سطر لتفتحه." : "Tap a line to open it."}
        />

        <TodoList
          locale={locale}
          items={[
            {
              count: receipts.count ?? 0,
              href: "/orders?status=receipts",
              label: ar ? "إيصالات وأوردرات تنتظر موافقتك" : "Receipts and orders to approve",
              icon: Receipt,
            },
            {
              count: pieces(workshop?.toMake),
              href: "/workshop",
              label: ar ? "قطع مطلوب تصنيعها" : "Pieces to make",
              icon: Scissors,
            },
            {
              count: toShip.count ?? 0,
              href: "/orders?status=to_ship",
              label: ar ? "طلبات للتجهيز والشحن" : "Orders to pack and send",
              icon: Truck,
            },
            {
              count: returns.count ?? 0,
              href: "/commercial",
              label: ar ? "طلبات استرجاع مفتوحة" : "Returns waiting for you",
              icon: Undo2,
            },
            {
              count: pieces(workshop?.waiting),
              href: "/workshop?tab=check",
              label: ar ? "قطع رجعت ومحتاجة فحص" : "Returned pieces to check",
              icon: PackageSearch,
            },
            {
              count: reviews.count ?? 0,
              href: "/reviews?status=pending",
              label: ar ? "تقييمات تنتظر النشر" : "Reviews to approve",
              icon: MessageSquareText,
            },
            {
              count: catalogue.lowStockVariants,
              href: "/products?status=low",
              label: ar ? "مقاسات قاربت على النفاد" : "Sizes running out",
              icon: TriangleAlert,
            },
          ]}
        />

        <div className="grid gap-3 sm:grid-cols-3">
          {([
            ["/products/new", ar ? "أضف منتجاً" : "Add a product", Plus],
            ["/orders", ar ? "كل الطلبات" : "See all orders", ShoppingBag],
            ["/banners", ar ? "غيّر صورة الواجهة" : "Change the home photo", ImageIcon],
          ] as const).map(([path, label, Icon]) => (
            <Link
              key={path}
              href={`/${locale}/admin${path}` as Route}
              className="flex min-h-16 items-center gap-3 rounded-xs border border-[var(--border-subtle)] bg-white px-4 text-base font-bold hover:border-[#0e7468]"
            >
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-[#dce9e5] text-[#073b36]">
                <Icon size={20} aria-hidden="true" />
              </span>
              {label}
            </Link>
          ))}
        </div>

        <Fold
          title={ar ? "الزوار والأرقام" : "Visitors and numbers"}
          hint={ar ? "افتحها عندما تريد معرفة أداء المتجر." : "Open when you want to see how the shop is doing."}
          open={query.period !== undefined}
        >
          <div className="grid min-w-0 gap-6">
        <section>
          <SectionHeading
            eyebrow={ar ? "نظرة عامة" : "PERFORMANCE OVERVIEW"}
            title={
              ar ? "ما الذي يحدث في المتجر؟" : "What’s happening in the store?"
            }
            action={
              <div className="flex rounded-full border border-black/10 bg-white p-1">
                {[7, 30, 90].map((days) => (
                  <Link
                    key={days}
                    href={`/${locale}/admin?period=${days}` as Route}
                    className={`flex min-h-11 min-w-11 items-center justify-center rounded-full px-3 text-sm font-bold ${period === days ? "bg-[#073b36] text-white" : "text-neutral-500"}`}
                  >
                    {days}D
                  </Link>
                ))}
              </div>
            }
          />

          <div className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <MetricCard
              icon={Users}
              label={ar ? "الزوار" : "Visitors"}
              value={analytics.metrics.visitors}
              change={trend(
                analytics.metrics.visitors,
                analytics.previous.visitors,
              )}
            />
            <MetricCard
              icon={Eye}
              label={ar ? "مشاهدات الصفحات" : "Page views"}
              value={analytics.metrics.pageViews}
              change={trend(
                analytics.metrics.pageViews,
                analytics.previous.pageViews,
              )}
            />
            <MetricCard
              icon={ShoppingBag}
              label={ar ? "الإضافة للسلة" : "Add to carts"}
              value={analytics.metrics.addToCarts}
              detail={`${analytics.metrics.cartRate}% ${ar ? "من مشاهدات المنتجات" : "of product views"}`}
            />
            <MetricCard
              icon={MousePointerClick}
              label={ar ? "نية الشراء" : "Checkout intent"}
              value={analytics.metrics.checkouts}
              detail={`${analytics.metrics.checkoutRate}% ${ar ? "من الجلسات" : "of sessions"}`}
            />
          </div>

          <div className="mt-4 grid gap-4 xl:grid-cols-[1.5fr_.5fr]">
            <div className="rounded-xs border border-black/10 bg-white p-5 md:p-7">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h3 className="font-serif text-2xl">
                    {ar ? "اتجاه الزيارات" : "Traffic trend"}
                  </h3>
                  <p className="mt-1 text-xs text-neutral-500">
                    {ar
                      ? "المشاهدات اليومية خلال الفترة"
                      : `Daily page views · last ${period} days`}
                  </p>
                </div>
                <BarChart3 className="text-[#0e7468]" strokeWidth={1.4} />
              </div>
              <TrafficChart data={analytics.daily} locale={locale} />
            </div>
            <div className="border border-black/10 bg-[#dce9e5] p-5 md:p-7">
              <h3 className="font-serif text-2xl">
                {ar ? "إشارات الاهتمام" : "Intent signals"}
              </h3>
              <dl className="mt-5 divide-y divide-black/10">
                <Signal
                  label={ar ? "مشاهدات المنتجات" : "Product views"}
                  value={analytics.metrics.productViews}
                  icon={Eye}
                />
                <Signal
                  label={ar ? "إضافات المفضلة" : "Wishlist adds"}
                  value={analytics.metrics.wishlistAdds}
                  icon={Heart}
                />
                <Signal
                  label={ar ? "اشتراكات البريد" : "Email signups"}
                  value={analytics.metrics.newsletterSignups}
                  icon={Mail}
                />
                <Signal
                  label={ar ? "زيارات إنستجرام" : "Instagram clicks"}
                  value={analytics.metrics.instagramClicks}
                  icon={ArrowUpRight}
                />
              </dl>
            </div>
          </div>
        </section>

        <section className="grid gap-4 xl:grid-cols-[1.15fr_.85fr]">
          <div className="border border-black/10 bg-[#fffaf0] p-5 md:p-7">
            <div className="flex items-center gap-3">
              <span className="grid size-10 place-items-center rounded-full bg-[#f0cf8e]">
                <Lightbulb size={18} />
              </span>
              <div>
                <p className="eyebrow text-[#8d5f12]">
                  {ar ? "مستشار التسويق" : "MARKETING ADVISOR"}
                </p>
                <h2 className="mt-1 font-serif text-3xl">
                  {ar ? "الخطوات ذات الأولوية" : "Priority moves"}
                </h2>
              </div>
            </div>
            <div className="mt-6 grid gap-3">
              {insights.map((insight, index) => (
                <article
                  key={insight}
                  className="flex gap-4 border-t border-black/10 pt-4"
                >
                  <span className="font-serif text-2xl text-[#b47a1d]">
                    0{index + 1}
                  </span>
                  <p className="text-sm leading-6 text-neutral-700">
                    {insight}
                  </p>
                </article>
              ))}
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-3 xl:grid-cols-1">
            <Breakdown
              title={ar ? "مصادر الزيارة" : "Traffic sources"}
              items={analytics.channels.map((item) => ({
                label: item.channel,
                value: item.visitors,
              }))}
              empty={
                ar
                  ? "ستظهر المصادر بعد بدء الزيارات."
                  : "Sources appear as traffic arrives."
              }
            />
            <Breakdown
              title={ar ? "الأجهزة" : "Devices"}
              items={analytics.devices.map((item) => ({
                label: item.device,
                value: item.visitors,
              }))}
              empty={ar ? "لا توجد بيانات بعد." : "No device data yet."}
            />
            <Breakdown
              title={ar ? "اللغة" : "Language"}
              items={analytics.locales.map((item) => ({
                label: item.locale.toUpperCase(),
                value: item.visitors,
              }))}
              empty={ar ? "لا توجد بيانات بعد." : "No language data yet."}
            />
          </div>
        </section>

        <section className="grid gap-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-serif text-xl md:text-2xl">{ar ? "صحة الكتالوج" : "Catalogue health"}</h2>
            <Link href={`/${locale}/admin/products` as Route} className="inline-flex min-h-11 items-center gap-1 text-sm font-bold text-[#0e7468]">
              {ar ? "إدارة المنتجات" : "Manage products"}
              <ArrowUpRight size={16} className="rtl:-scale-x-100" aria-hidden="true" />
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <MiniMetric label={ar ? "كل المنتجات" : "Products"} value={products.length} />
            <MiniMetric label={ar ? "منشور" : "Published"} value={catalogue.active} tone="green" />
            <MiniMetric label={ar ? "مسودة" : "Drafts"} value={catalogue.drafts} />
            <MiniMetric
              label={ar ? "مخزون منخفض" : "Low-stock SKUs"}
              value={catalogue.lowStockVariants}
              tone={catalogue.lowStockVariants ? "amber" : "green"}
            />
          </div>
        </section>

        <section className="grid gap-4 xl:grid-cols-2">
          <RankedList
            title={ar ? "أكثر المنتجات اهتماماً" : "Most engaging products"}
            items={analytics.topProducts.map((item) => ({
              label: item.title,
              value: item.product_views,
              detail: `${item.add_to_carts} ${ar ? "إضافة للسلة" : "cart adds"}`,
            }))}
            empty={
              ar
                ? "ستظهر المنتجات بعد جمع مشاهدات."
                : "Products will rank after views are collected."
            }
          />
          <RankedList
            title={ar ? "أكثر الصفحات زيارة" : "Top landing pages"}
            items={analytics.topPages.map((item) => ({
              label: item.path,
              value: item.views,
              detail: `${item.visitors} ${ar ? "زائر" : "visitors"}`,
            }))}
            empty={
              ar
                ? "ستظهر الصفحات بعد بدء الزيارات."
                : "Pages will rank as visits arrive."
            }
          />
        </section>

        <section className="border border-[#0e7468]/20 bg-[#dce9e5] p-5 text-xs leading-6 text-neutral-700 md:p-7">
          <div className="flex gap-3">
            <Sparkles className="mt-1 shrink-0 text-[#0e7468]" size={18} />
            <p>
              {ar
                ? `يوجد ${customerResult.count ?? 0} حساب عميل و${subscriberResult.count ?? 0} مشترك نشط في القائمة البريدية. التحليلات لا تجمع عناوين IP أو بيانات شخصية حساسة، وتبدأ من تاريخ إطلاق هذا النظام.`
                : `There are ${customerResult.count ?? 0} customer accounts and ${subscriberResult.count ?? 0} active email subscribers. Analytics avoids IP addresses and sensitive personal data, and begins accumulating from this system’s launch date.`}
            </p>
          </div>
        </section>
          </div>
        </Fold>
      </div>
    </main>
  );
}

function TodoList({
  locale,
  items,
}: {
  locale: Locale;
  items: { count: number; href: string; label: string; icon: typeof Plus }[];
}) {
  const waiting = items.filter((item) => item.count > 0);
  if (!waiting.length)
    return (
      <p className="flex min-h-20 items-center gap-3 rounded-xs border border-emerald-200 bg-emerald-50 px-4 text-base font-bold text-emerald-900">
        <CheckCircle2 size={24} aria-hidden="true" />
        {locale === "ar" ? "كل شيء تمام. لا يوجد ما ينتظرك." : "All done. Nothing is waiting for you."}
      </p>
    );
  return (
    <ul className="grid gap-3">
      {waiting.map(({ count, href, label, icon: Icon }) => (
        <li key={href}>
          <Link
            href={`/${locale}/admin${href}` as Route}
            className="flex min-h-18 items-center gap-4 rounded-xs border border-amber-300 bg-amber-50 px-4 py-3 hover:border-amber-500"
          >
            <Icon size={22} aria-hidden="true" className="shrink-0 text-amber-800" />
            <span className="min-w-0 flex-1 text-base font-bold">{label}</span>
            <strong className="font-serif text-3xl">{count}</strong>
            <ChevronRight size={20} aria-hidden="true" className="shrink-0 rtl:-scale-x-100" />
          </Link>
        </li>
      ))}
    </ul>
  );
}

function marketingInsights(
  locale: Locale,
  data: AnalyticsSummary,
  lowStock: number,
) {
  const ar = locale === "ar";
  const results: string[] = [];
  if (data.metrics.visitors < 10)
    results.push(
      ar
        ? "ابدأ حملات إنستجرام بروابط UTM واضحة؛ لوحة التحكم ستفصل كل مصدر تلقائياً."
        : "Launch Instagram campaigns with clear UTM links; this dashboard will automatically separate each traffic source.",
    );
  else if (trend(data.metrics.visitors, data.previous.visitors) < 0)
    results.push(
      ar
        ? "الزوار أقل من الفترة السابقة. أعد تنشيط أفضل منشورات إنستجرام واختبر عرضاً محدوداً."
        : "Visitors are down versus the prior period. Reuse your strongest Instagram creative and test a time-limited offer.",
    );
  else
    results.push(
      ar
        ? "الزيارات تنمو. زد الميزانية تدريجياً على المصدر الأعلى أداءً بدلاً من توزيعها بالتساوي."
        : "Traffic is growing. Scale the leading source gradually instead of spreading budget evenly.",
    );

  if (data.metrics.productViews > 5 && data.metrics.cartRate < 8)
    results.push(
      ar
        ? "نسبة الإضافة للسلة منخفضة؛ اختبر صوراً أوضح، فيديو قصير، ومزايا الخامة والمقاس أعلى صفحة المنتج."
        : "Add-to-cart rate is soft; test clearer imagery, a short video, and stronger fabric/fit benefits above the fold.",
    );
  else
    results.push(
      ar
        ? "راقب نسبة الإضافة للسلة لكل منتج، وروّج للمنتجات التي تجمع بين المشاهدة العالية والنية الشرائية."
        : "Watch add-to-cart rate per product and promote designs that combine strong views with purchase intent.",
    );

  if (
    data.metrics.addToCarts > 3 &&
    data.metrics.checkouts / data.metrics.addToCarts < 0.35
  )
    results.push(
      ar
        ? "هناك تسرب بين السلة وواتساب؛ وضّح تكلفة الشحن ومدة التوصيل وأضف حافزاً لإتمام الطلب."
        : "Intent drops between cart and WhatsApp; make shipping cost/timing explicit and test a checkout incentive.",
    );
  else if (lowStock > 0)
    results.push(
      ar
        ? `أعد تزويد ${lowStock} من المقاسات منخفضة المخزون قبل توجيه إعلانات مدفوعة إليها.`
        : `Restock ${lowStock} low-stock SKUs before sending paid traffic to those products.`,
    );
  else
    results.push(
      ar
        ? "المخزون بحالة جيدة. استخدم المنتجات الأعلى مشاهدة لإنشاء مجموعات إعلانية منفصلة للرجال والنساء."
        : "Inventory is healthy. Turn the most-viewed designs into separate men’s and women’s ad sets.",
    );
  return results.slice(0, 3);
}

function trend(current: number, previous: number) {
  if (!previous) return current ? 100 : 0;
  return Math.round(((current - previous) / previous) * 100);
}

function SectionHeading({
  eyebrow,
  title,
  action,
}: {
  eyebrow: string;
  title: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <p className="text-xs font-semibold text-[#0e7468]">{eyebrow}</p>
        <h2 className="mt-1 font-serif text-xl md:text-2xl">{title}</h2>
      </div>
      {action}
    </div>
  );
}

function MetricCard({
  icon: Icon,
  label,
  value,
  detail,
  change,
}: {
  icon: typeof Users;
  label: string;
  value: number | string;
  detail?: string;
  change?: number;
}) {
  return (
    <article className="rounded-xs border border-black/10 bg-white p-5">
      <div className="flex items-start justify-between">
        <Icon size={19} className="text-[#0e7468]" strokeWidth={1.5} />
        {change !== undefined && (
          <span
            className={`flex items-center text-xs font-bold ${change >= 0 ? "text-emerald-700" : "text-red-700"}`}
          >
            {change >= 0 ? (
              <ArrowUpRight size={12} />
            ) : (
              <ArrowDownRight size={12} />
            )}
            {Math.abs(change)}%
          </span>
        )}
      </div>
      <p className="mt-6 text-xs font-bold text-neutral-500">
        {label}
      </p>
      <strong className="mt-2 block font-serif text-4xl font-normal">
        {typeof value === "number" ? value.toLocaleString() : value}
      </strong>
      {detail && <p className="mt-2 text-xs text-neutral-500">{detail}</p>}
    </article>
  );
}

function Signal({
  label,
  value,
  icon: Icon,
}: {
  label: string;
  value: number;
  icon: typeof Eye;
}) {
  return (
    <div className="flex items-center justify-between py-3">
      <dt className="flex items-center gap-2 text-xs">
        <Icon size={14} />
        {label}
      </dt>
      <dd className="font-serif text-xl">{value.toLocaleString()}</dd>
    </div>
  );
}

function TrafficChart({
  data,
  locale,
}: {
  data: AnalyticsSummary["daily"];
  locale: Locale;
}) {
  const max = Math.max(1, ...data.map((item) => item.pageViews));
  if (!data.some((item) => item.pageViews))
    return (
      <div className="mt-8 grid h-44 place-items-center border border-dashed border-black/15 text-center text-xs text-neutral-500">
        {locale === "ar"
          ? "يبدأ الرسم مع وصول أولى الزيارات."
          : "The chart begins with the first tracked visits."}
      </div>
    );
  return (
    <>
    <div
      className="mt-8 flex h-44 items-end gap-1"
      role="img"
      aria-label={locale === "ar" ? "المشاهدات اليومية، الأرقام في الجدول أدناه" : "Daily page views; the numbers are in the table below"}
    >
      {data.map((item) => (
        <div
          key={item.date}
          className="group relative flex h-full min-w-0 flex-1 items-end"
        >
          <div
            className="w-full bg-[#0e7468] transition hover:bg-[#073b36]"
            style={{ height: `${Math.max(3, (item.pageViews / max) * 100)}%` }}
          />
          <span className="pointer-events-none absolute bottom-full start-1/2 z-10 mb-2 hidden -translate-x-1/2 whitespace-nowrap bg-neutral-950 px-2 py-1 text-xs text-white group-hover:block">
            {new Intl.DateTimeFormat(locale, {
              month: "short",
              day: "numeric",
            }).format(new Date(item.date))}
            : {item.pageViews}
          </span>
        </div>
      ))}
    </div>
    <details className="mt-2">
      <summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold text-[#0e7468]">
        {locale === "ar" ? "عرض الأرقام" : "View numbers"}
      </summary>
      <div className="max-h-64 overflow-y-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-start">
              <th scope="col" className="py-1 text-start">{locale === "ar" ? "اليوم" : "Day"}</th>
              <th scope="col" className="py-1 text-end">{locale === "ar" ? "المشاهدات" : "Page views"}</th>
            </tr>
          </thead>
          <tbody>
            {data.map((item) => (
              <tr key={item.date} className="border-t border-black/5">
                <td className="py-1">{new Intl.DateTimeFormat(locale, { month: "short", day: "numeric" }).format(new Date(item.date))}</td>
                <td className="py-1 text-end">{item.pageViews}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
    </>
  );
}

function Breakdown({
  title,
  items,
  empty,
}: {
  title: string;
  items: { label: string; value: number }[];
  empty: string;
}) {
  const max = Math.max(1, ...items.map((item) => item.value));
  return (
    <article className="rounded-xs border border-black/10 bg-white p-5">
      <h3 className="font-serif text-xl">{title}</h3>
      {items.length ? (
        <div className="mt-4 grid gap-3">
          {items.slice(0, 5).map((item) => (
            <div key={item.label}>
              <div className="flex justify-between text-xs">
                <span className="max-w-[75%] truncate">{item.label}</span>
                <strong>{item.value}</strong>
              </div>
              <div className="mt-1 h-1 bg-black/5">
                <div
                  className="h-full bg-[#0e7468]"
                  style={{ width: `${(item.value / max) * 100}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      ) : (
        <p className="mt-4 text-xs text-neutral-500">{empty}</p>
      )}
    </article>
  );
}

function RankedList({
  title,
  items,
  empty,
}: {
  title: string;
  items: { label: string; value: number; detail: string }[];
  empty: string;
}) {
  return (
    <article className="rounded-xs border border-black/10 bg-white p-5 md:p-7">
      <h3 className="font-serif text-2xl">{title}</h3>
      {items.length ? (
        <ol className="mt-5 divide-y divide-black/10">
          {items.slice(0, 6).map((item, index) => (
            <li key={item.label} className="flex items-center gap-4 py-3">
              <span className="grid size-7 place-items-center rounded-full bg-[#dce9e5] text-xs font-bold">
                {index + 1}
              </span>
              <div className="min-w-0 flex-1">
                <strong className="block truncate text-xs">{item.label}</strong>
                <span className="text-xs text-neutral-500">
                  {item.detail}
                </span>
              </div>
              <strong className="font-serif text-xl">{item.value}</strong>
            </li>
          ))}
        </ol>
      ) : (
        <p className="mt-5 text-xs text-neutral-500">{empty}</p>
      )}
    </article>
  );
}
