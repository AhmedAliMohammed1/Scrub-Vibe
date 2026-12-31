import type { Route } from "next";
import Link from "next/link";
import {
  BadgePercent,
  FolderTree,
  ImageIcon,
  LayoutDashboard,
  MessageSquareText,
  Package,
  Ruler,
  ShoppingBag,
  ShieldCheck,
  TrendingUp,
  Truck,
} from "lucide-react";
import { notFound } from "next/navigation";
import { storefrontUrl } from "@/lib/application-urls";
import { requireRoles } from "@/server/auth/roles";
import { isLocale } from "@/lib/i18n";
import { signOutAction } from "@/features/auth/actions";
import { canManageUserRoles } from "@/server/auth/policy";
import { AdminNav } from "@/features/admin/admin-nav";

export default async function AdminLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const { roles } = await requireRoles(["support", "warehouse", "content_editor", "product_manager", "analyst", "admin", "super_admin"]);
  const elevated = roles.includes("admin") || roles.includes("super_admin");
  const ar = locale === "ar";
  const items = ([
    [LayoutDashboard, ar ? "الرئيسية" : "Overview", `/${locale}/admin`],
    [ShoppingBag, ar ? "الطلبات" : "Orders", `/${locale}/admin/orders`],
    [MessageSquareText, ar ? "التقييمات" : "Reviews", `/${locale}/admin/reviews`],
    [Package, ar ? "المنتجات" : "Products", `/${locale}/admin/products`],
    [FolderTree, ar ? "الأقسام" : "Categories", `/${locale}/admin/categories`],
    [Truck, ar ? "الشحن" : "Shipping", `/${locale}/admin/shipping`],
    [BadgePercent, ar ? "الخصومات" : "Discounts", `/${locale}/admin/discounts`],
    [
      TrendingUp,
      ar ? "النمو التجاري" : "Commercial",
      `/${locale}/admin/commercial`,
    ],
    [ImageIcon, ar ? "المحتوى" : "Content", `/${locale}/admin/banners`],
    [Ruler, ar ? "المقاسات" : "Sizes", `/${locale}/admin/sizes`],
    ...(canManageUserRoles(roles) ? [[ShieldCheck, ar ? "صلاحيات المستخدمين" : "User roles", `/${locale}/admin/users`] as const] : []),
  ] as const).filter((item) => elevated || item[2].endsWith("/commercial") || (item[2].endsWith("/orders") && roles.some(role => ["support", "warehouse"].includes(role))) || (item[2].endsWith("/reviews") && roles.some(role => ["content_editor", "product_manager"].includes(role))) || (item[2].endsWith("/categories") && roles.includes("product_manager")) || (item[2].endsWith("/products") && roles.includes("product_manager")));
  const navItems = items.map(([Icon, label, href]) => ({
    href,
    label,
    icon: <Icon size={18} aria-hidden="true" />,
  }));
  const home = `/${locale}/admin${elevated ? "" : "/commercial"}` as Route;
  const brand = (
    <Link href={home} dir="ltr" className="flex min-h-11 shrink-0 items-center text-base font-black tracking-[-.04em]">
      SCRUB <span className="ms-1 font-light text-[#81c5b8]">VIBE</span>
    </Link>
  );

  return (
    <div className="admin-shell min-h-screen bg-[var(--surface-canvas)] lg:grid lg:grid-cols-[232px_minmax(0,1fr)]">
      <aside className="hidden bg-[#052c28] text-white lg:sticky lg:top-0 lg:flex lg:h-screen lg:flex-col lg:gap-3 lg:p-3">
        <div className="px-3">{brand}</div>
        <AdminNav
          items={navItems}
          label={ar ? "تنقل لوحة الإدارة" : "Admin navigation"}
          className="hidden min-h-0 flex-1 gap-1 overflow-y-auto lg:flex lg:flex-col"
          itemClassName="flex min-h-11 items-center gap-3 rounded-full px-4 text-sm font-semibold transition-colors"
        />
      </aside>

      <div className="min-w-0">
        <header className="sticky top-0 z-40 bg-[#052c28] text-white lg:border-b lg:border-[var(--border-subtle)] lg:bg-white lg:text-[var(--text-strong)]">
          <div className="flex min-h-14 items-center gap-2 px-4 lg:px-8">
            <div className="lg:hidden">{brand}</div>
            <Link
              href={storefrontUrl(locale) as Route}
              className="ms-auto inline-flex min-h-11 shrink-0 items-center rounded-full px-3 text-sm font-semibold hover:underline"
            >
              {ar ? "عرض المتجر" : "View store"}
            </Link>
            <form action={signOutAction} className="shrink-0">
              <input type="hidden" name="locale" value={locale} />
              <button type="submit" className="min-h-11 rounded-full px-3 text-sm font-semibold opacity-85 hover:opacity-100">
                {ar ? "خروج" : "Sign out"}
              </button>
            </form>
          </div>
          <AdminNav
            items={navItems}
            label={ar ? "تنقل لوحة الإدارة للموبايل" : "Admin mobile navigation"}
            className="no-scrollbar flex gap-1 overflow-x-auto px-2 pb-2 lg:hidden"
            itemClassName="flex min-h-11 shrink-0 items-center gap-2 rounded-full px-3.5 text-sm font-semibold"
          />
        </header>
        {children}
      </div>
    </div>
  );
}
