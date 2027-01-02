import { DeleteCode } from "@/features/promotions/delete-code";
import { PayFullForm } from "@/features/promotions/pay-full-form";
import { PAY_FULL_COLUMNS, payFullSettings } from "@/features/promotions/pay-full";
import { Fold, PageHeader } from "@/components/admin/ui";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  BarChart3,
  BadgePercent,
  CircleDollarSign,
  TicketCheck,
} from "lucide-react";
import {
  CampaignForm,
  DiscountCodeForm,
  type AdminCampaign,
  type AdminDiscountCode,
} from "@/features/promotions/admin-forms";
import { isLocale } from "@/lib/i18n";
import { formatMoney } from "@/lib/money";
import { requireRoles } from "@/server/auth/roles";
import { PaginationNav } from "@/components/ui/pagination-nav";
import { paginateItems, parsePage } from "@/lib/pagination";

export const metadata: Metadata = {
  title: "Discounts & campaigns | Scrub Vibe Admin",
  robots: { index: false, follow: false },
};

type Redemption = {
  id: number;
  /** Empty when the code has since been deleted. */
  discount_code_id: number | null;
  campaign_id: number | null;
  discount_minor: number;
  subtotal_minor: number;
  redeemed_at: string;
  orders: { total_minor: number } | null;
};

type CodeWithStats = AdminDiscountCode & {
  discount_campaigns: { name_en: string; name_ar: string } | null;
};

const RECORDS_PER_PAGE = 10;

export default async function AdminDiscountsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ campaignPage?: string; codePage?: string; deleted?: string; failed?: string }>;
}) {
  const [{ locale }, query] = await Promise.all([params, searchParams]);
  if (!isLocale(locale)) notFound();
  const { supabase } = await requireRoles(["admin", "super_admin"]);
  const [campaignsResult, codesResult, shopResult, payFullResult, redemptionsResult] = await Promise.all([
    supabase
      .from("discount_campaigns")
      .select("*")
      .order("starts_on", { ascending: false }),
    supabase
      .from("discount_codes")
      .select("*, discount_campaigns(name_en, name_ar)")
      .order("created_at", { ascending: false }),
    supabase.from("shop_settings").select(PAY_FULL_COLUMNS).single(),
    // Cancelled orders gave nothing away.
    supabase
      .from("orders")
      .select("pay_full_discount_minor")
      .gt("pay_full_discount_minor", 0)
      .neq("status", "cancelled"),
    // Asked for on their own: a deleted code's uses still count towards totals and budgets.
    supabase.from("discount_redemptions").select("id, discount_code_id, campaign_id, discount_minor, orders(total_minor)"),
  ]);
  if (campaignsResult.error || codesResult.error || shopResult.error || payFullResult.error || redemptionsResult.error)
    throw new Error("Discount campaigns could not be loaded.");

  const campaigns = campaignsResult.data as AdminCampaign[];
  const codes = codesResult.data as unknown as CodeWithStats[];
  const redemptions = redemptionsResult.data as unknown as Redemption[];
  const discountSpend = redemptions.reduce(
    (sum, item) => sum + item.discount_minor,
    0,
  );
  const attributedRevenue = redemptions.reduce(
    (sum, item) => sum + (item.orders?.total_minor ?? 0),
    0,
  );
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Cairo",
  }).format(new Date());
  const activeCampaigns = campaigns.filter(
    (item) =>
      item.is_active && item.starts_on <= today && item.ends_on >= today,
  ).length;
  const activeCodes = codes.filter(
    (item) =>
      item.is_active &&
      (!item.starts_on || item.starts_on <= today) &&
      (!item.ends_on || item.ends_on >= today),
  ).length;
  const pagedCampaigns = paginateItems(
    campaigns,
    parsePage(query.campaignPage),
    RECORDS_PER_PAGE,
  );
  const pagedCodes = paginateItems(
    codes,
    parsePage(query.codePage),
    RECORDS_PER_PAGE,
  );
  const ar = locale === "ar";
  const pageQuery = { campaignPage: query.campaignPage, codePage: query.codePage };

  return (
    <main className="min-w-0">
      <div className="mx-auto max-w-5xl px-4 pt-5 md:px-8">
        <PageHeader title={ar ? "الخصومات" : "Discounts"} hint={ar ? "خصم الدفع الكامل، والأكواد اللي العميل بيكتبها وهو بيدفع." : "The pay-in-full discount, and codes a customer types at checkout."} />
      </div>

      <div className="mx-auto grid max-w-5xl gap-4 px-4 py-5 md:px-8">
        {query.deleted && (
          <p role="status" className="rounded-xs border border-emerald-300 bg-emerald-50 p-4 text-sm font-semibold text-emerald-900">
            {ar ? "اتحذف الكود " : "Deleted code "}
            <bdi translate="no" className="break-all font-mono">{query.deleted}</bdi>.
          </p>
        )}
        {query.failed && (
          <p role="alert" className="rounded-xs border border-rose-300 bg-rose-50 p-4 text-sm font-semibold text-rose-900">
            {ar ? "الكود ما اتحذفش. حدّث الصفحة وجرب تاني." : "The code was not deleted. Refresh and try again."}
          </p>
        )}
        <PayFullForm
          locale={locale}
          settings={payFullSettings(shopResult.data)}
          orders={payFullResult.data.length}
          givenMinor={payFullResult.data.reduce((sum, order) => sum + order.pay_full_discount_minor, 0)}
        />

        <Fold title={ar ? "أضف كود خصم" : "New discount code"} hint={ar ? "اختر الكود والخصم ثم احفظ." : "Choose the word and how much it takes off."}>
          <DiscountCodeForm locale={locale} campaigns={campaigns} />
        </Fold>

        <section>
          <h2 className="font-serif text-xl md:text-2xl">{ar ? "أكوادك" : "Your codes"}</h2>
          <PaginationNav
            locale={locale}
            pathname={`/${locale}/admin/discounts`}
            searchParams={pageQuery}
            currentPage={pagedCodes.pagination.currentPage}
            totalItems={codes.length}
            pageSize={RECORDS_PER_PAGE}
            pageParam="codePage"
            anchor="discount-code-list"
            itemLabel={{ en: "codes", ar: "كود" }}
            className="mt-5"
          />
          <div id="discount-code-list" className="mt-5 grid scroll-mt-6 gap-4">
            {pagedCodes.items.map((code) => {
              const uses = redemptions.filter((item) => item.discount_code_id === code.id);
              const used = uses.length;
              const spent = uses.reduce(
                (sum, item) => sum + item.discount_minor,
                0,
              );
              return (
                <article
                  key={code.id}
                  className="border border-black/10 bg-white p-5 md:p-6"
                >
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="font-mono text-2xl font-bold">
                          {code.code}
                        </h3>
                        <Tag>
                          {code.is_active
                            ? ar
                              ? "نشط"
                              : "Active"
                            : ar
                              ? "متوقف"
                              : "Paused"}
                        </Tag>
                      </div>
                      <p className="mt-2 text-xs text-neutral-500">
                        {code.discount_campaigns
                          ? ar
                            ? code.discount_campaigns.name_ar
                            : code.discount_campaigns.name_en
                          : ar
                            ? "بدون حملة"
                            : "Standalone code"}{" "}
                        ·{" "}
                        {code.discount_type === "percentage"
                          ? `${code.value / 100}%`
                          : formatMoney(code.value, locale)}
                      </p>
                    </div>
                    <div className="grid grid-cols-3 gap-5 text-end text-xs">
                      <Stat
                        label={ar ? "استخدام" : "Uses"}
                        value={`${used}${code.usage_limit ? ` / ${code.usage_limit}` : ""}`}
                      />
                      <Stat
                        label={ar ? "لكل عميل" : "Per customer"}
                        value={String(code.per_customer_limit)}
                      />
                      <Stat
                        label={ar ? "إجمالي الخصم" : "Discount given"}
                        value={formatMoney(spent, locale)}
                      />
                    </div>
                  </div>
                  <p className="mt-4 text-xs text-neutral-500">
                    {ar ? "حد الطلب" : "Minimum order"}:{" "}
                    {formatMoney(code.minimum_subtotal_minor, locale)}
                    {code.maximum_discount_minor
                      ? ` · ${ar ? "أقصى خصم" : "Maximum discount"}: ${formatMoney(code.maximum_discount_minor, locale)}`
                      : ""}
                    {code.starts_on || code.ends_on
                      ? ` · ${code.starts_on ?? "…"} → ${code.ends_on ?? "…"}`
                      : ""}
                  </p>
                  <details className="mt-4 border-t border-black/10 pt-4">
                    <summary className="flex min-h-11 cursor-pointer items-center text-xs font-bold">
                      {ar ? "تعديل الكود" : "Edit code"}
                    </summary>
                    <div className="mt-4">
                      <DiscountCodeForm
                        locale={locale}
                        campaigns={campaigns}
                        discountCode={code}
                      />
                    </div>
                  </details>
                  <DeleteCode locale={locale} id={code.id} code={code.code} used={used} />
                </article>
              );
            })}
          </div>
          {!codes.length && (
            <Empty>
              {ar ? "لا توجد أكواد خصم بعد." : "No discount codes yet."}
            </Empty>
          )}
          <PaginationNav
            locale={locale}
            pathname={`/${locale}/admin/discounts`}
            searchParams={pageQuery}
            currentPage={pagedCodes.pagination.currentPage}
            totalItems={codes.length}
            pageSize={RECORDS_PER_PAGE}
            pageParam="codePage"
            anchor="discount-code-list"
            itemLabel={{ en: "codes", ar: "كود" }}
            hideWhenSinglePage
            className="mt-5"
          />
        </section>
        <Fold
          title={ar ? "الحملات" : "Campaigns"}
          hint={ar ? "اختياري: لتجميع الأكواد وتحديد ميزانية." : "Optional: group codes together and give them a budget."}
          open={query.campaignPage !== undefined}
        >
          <div className="grid gap-6">
            <CampaignForm locale={locale} today={today} />
        <section>
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="eyebrow text-[#0e7468]">
                {ar ? "الأداء" : "CAMPAIGN PERFORMANCE"}
              </p>
              <h2 className="mt-2 font-serif text-xl md:text-2xl">
                {ar ? "الحملات الحالية" : "Current campaigns"}
              </h2>
            </div>
            <p className="text-xs text-neutral-500">
              {ar
                ? "قيمة الطلبات هي إجمالي الطلبات التي استخدمت كوداً، وليست الإيراد المحصل."
                : "Order value is the total of orders that redeemed a code, not collected revenue."}
            </p>
          </div>
          <PaginationNav
            locale={locale}
            pathname={`/${locale}/admin/discounts`}
            searchParams={pageQuery}
            currentPage={pagedCampaigns.pagination.currentPage}
            totalItems={campaigns.length}
            pageSize={RECORDS_PER_PAGE}
            pageParam="campaignPage"
            anchor="campaign-list"
            itemLabel={{ en: "campaigns", ar: "حملة" }}
            className="mt-5"
          />
          <div id="campaign-list" className="mt-5 grid scroll-mt-6 gap-4">
            {pagedCampaigns.items.map((campaign) => {
              const campaignRedemptions = redemptions.filter(
                (item) => item.campaign_id === campaign.id,
              );
              const spent = campaignRedemptions.reduce(
                (sum, item) => sum + item.discount_minor,
                0,
              );
              const revenue = campaignRedemptions.reduce(
                (sum, item) => sum + (item.orders?.total_minor ?? 0),
                0,
              );
              const status = !campaign.is_active
                ? ar
                  ? "متوقفة"
                  : "Paused"
                : campaign.starts_on > today
                  ? ar
                    ? "قادمة"
                    : "Upcoming"
                  : campaign.ends_on < today
                    ? ar
                      ? "منتهية"
                      : "Ended"
                    : ar
                      ? "نشطة"
                      : "Active";
              return (
                <article
                  key={campaign.id}
                  className="border border-black/10 bg-white p-5 md:p-7"
                >
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-serif text-3xl">
                          {ar ? campaign.name_ar : campaign.name_en}
                        </h3>
                        <Tag>{status}</Tag>
                        <Tag>{campaign.channel}</Tag>
                      </div>
                      <p className="mt-2 text-xs text-neutral-500">
                        {campaign.starts_on} → {campaign.ends_on}
                        {campaign.utm_campaign
                          ? ` · utm_campaign=${campaign.utm_campaign}`
                          : ""}
                      </p>
                    </div>
                    <div className="grid grid-cols-3 gap-5 text-end text-xs">
                      <Stat
                        label={ar ? "استخدام" : "Uses"}
                        value={String(campaignRedemptions.length)}
                      />
                      <Stat
                        label={ar ? "خصم" : "Spend"}
                        value={formatMoney(spent, locale)}
                      />
                      <Stat
                        label={ar ? "قيمة الطلبات" : "Order value"}
                        value={formatMoney(revenue, locale)}
                      />
                    </div>
                  </div>
                  {campaign.budget_minor && (
                    <div className="mt-5">
                      <div className="flex justify-between text-xs">
                        <span>{ar ? "استهلاك الميزانية" : "Budget used"}</span>
                        <strong>
                          {Math.min(
                            100,
                            Math.round((spent / campaign.budget_minor) * 100),
                          )}
                          % ·{" "}
                          {formatMoney(
                            campaign.budget_minor -
                              Math.min(spent, campaign.budget_minor),
                            locale,
                          )}{" "}
                          {ar ? "متبقي" : "remaining"}
                        </strong>
                      </div>
                      <div className="mt-2 h-2 bg-black/5">
                        <div
                          className="h-full bg-[#0e7468]"
                          style={{
                            width: `${Math.min(100, (spent / campaign.budget_minor) * 100)}%`,
                          }}
                        />
                      </div>
                    </div>
                  )}
                  <details className="mt-5 border-t border-black/10 pt-4">
                    <summary className="flex min-h-11 cursor-pointer items-center text-xs font-bold">
                      {ar ? "تعديل الحملة" : "Edit campaign"}
                    </summary>
                    <div className="mt-4">
                      <CampaignForm
                        locale={locale}
                        campaign={campaign}
                        today={today}
                      />
                    </div>
                  </details>
                </article>
              );
            })}
          </div>
          {!campaigns.length && (
            <Empty>
              {ar
                ? "أنشئ أول حملة لربط الأكواد بقناة وميزانية."
                : "Create the first campaign to connect codes to a channel and budget."}
            </Empty>
          )}
          <PaginationNav
            locale={locale}
            pathname={`/${locale}/admin/discounts`}
            searchParams={pageQuery}
            currentPage={pagedCampaigns.pagination.currentPage}
            totalItems={campaigns.length}
            pageSize={RECORDS_PER_PAGE}
            pageParam="campaignPage"
            anchor="campaign-list"
            itemLabel={{ en: "campaigns", ar: "حملة" }}
            hideWhenSinglePage
            className="mt-5"
          />
        </section>

          </div>
        </Fold>

        <Fold title={ar ? "الأرقام" : "Numbers"} hint={ar ? "كم مرة استُخدمت الأكواد وكم كلفت." : "How often codes were used and what they cost."}>
        <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
          <Metric
            icon={BarChart3}
            label={ar ? "الحملات النشطة" : "Active campaigns"}
            value={String(activeCampaigns)}
          />
          <Metric
            icon={BadgePercent}
            label={ar ? "الأكواد المتاحة" : "Available codes"}
            value={String(activeCodes)}
          />
          <Metric
            icon={TicketCheck}
            label={ar ? "مرات الاستخدام" : "Redemptions"}
            value={redemptions.length.toLocaleString(locale)}
          />
          <Metric
            icon={CircleDollarSign}
            label={ar ? "تكلفة الخصومات" : "Discount spend"}
            value={formatMoney(discountSpend, locale)}
          />
          <Metric
            icon={CircleDollarSign}
            label={
              ar
                ? "قيمة الطلبات باستخدام الأكواد"
                : "Code-attributed order value"
            }
            value={formatMoney(attributedRevenue, locale)}
          />
        </section>

        </Fold>
      </div>
    </main>
  );
}

function Metric({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof BarChart3;
  label: string;
  value: string;
}) {
  return (
    <article className="border border-black/10 bg-white p-5">
      <Icon size={19} className="text-[#0e7468]" />
      <p className="mt-5 text-xs font-bold text-neutral-500">
        {label}
      </p>
      <strong className="mt-2 block font-serif text-3xl font-normal">
        {value}
      </strong>
    </article>
  );
}
function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <span className="block text-xs font-bold tracking-wide text-neutral-500">
        {label}
      </span>
      <strong className="mt-1 block">{value}</strong>
    </div>
  );
}
function Tag({ children }: { children: React.ReactNode }) {
  return (
    <span className="bg-[#dce9e5] px-2 py-1 text-xs font-bold text-[#073b36]">
      {children}
    </span>
  );
}
function Empty({ children }: { children: React.ReactNode }) {
  return (
    <div className="mt-5 border border-dashed border-black/15 bg-white p-10 text-center text-sm text-neutral-500">
      {children}
    </div>
  );
}
